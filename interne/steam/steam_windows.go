package steam

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// 480 = Spacewar, l'application de test de Valve. Avec ton propre jeu sur Steam, change ce numéro.
const AppID = "480"

const (
	marque     = "harm-b7d1f0c2" // reconnaît nos salons parmi tous ceux de Spacewar
	Places     = 8
	canal      = 7
	MaxMessage = 4096

	mSalut, mReponse, mCle, mEtat = 1, 2, 3, 4
	fiable, rapide                = 8 | 1 | 32, 1 | 32 // NoNagle, et reprise des sessions coupées
)

// Les tailles et numéros viennent des en-têtes officiels (vérifiés par essais/tailles.cpp).
const (
	cbSalonEntre, cbSalonListe, cbSalonBouge, cbSalonExpulse, cbSalonCree = 504, 510, 506, 512, 513
	cbInvitation, cbSession, cbFini, cbDeconnecte                         = 333, 1251, 703, 103
)

type identite struct {
	typ, taille int32
	id          uint64
	_           [120]byte
}

func ident(id uint64) *identite { return &identite{typ: 16, taille: 8, id: id} }

type membre struct {
	nom    string
	ok     bool // a prouvé qu'il connaît le code (ou partie sans code)
	invite bool
	seau   Seau
}

// Salon : ce que la page doit savoir de la partie en cours.
type Membre struct {
	ID  string `json:"id"`
	Nom string `json:"nom"`
}

type Steam struct {
	dll     *windows.DLL
	procs   map[string]*windows.Proc
	emettre func(any)
	taches  chan func()
	fini    chan struct{}

	pret                              bool
	tuyau                             uintptr
	user, amis, mm, msg, utils, ruser uintptr
	moi                               uint64
	nom                               string
	attente                           map[uint64]func([]byte, bool)

	salon     uint64
	secret    []byte
	cle       []byte
	carte     string
	proto     string
	code      string
	membres   map[uint64]*membre
	invites   map[uint64]bool
	dernier   time.Time
	limiteCle time.Time // entrée en attente d'une preuve
	parCode   bool
	envoiMax  Seau
}

// Demarrer lance la boucle Steam dans son propre fil. emettre reçoit ce qui part vers la page.
func Demarrer(dll string, emettre func(any)) *Steam {
	s := &Steam{emettre: emettre, taches: make(chan func(), 64), fini: make(chan struct{}), procs: map[string]*windows.Proc{}, attente: map[uint64]func([]byte, bool){}}
	go s.boucle(dll)
	return s
}

func (s *Steam) faire(f func()) {
	select {
	case s.taches <- f:
	default: // file pleine : on jette plutôt que de bloquer la fenêtre
	}
}

func (s *Steam) Arreter() {
	select {
	case s.taches <- nil:
		select {
		case <-s.fini:
		case <-time.After(2 * time.Second):
		}
	default:
	}
}

// uintptrescapes : ce que désignent les arguments reste en place et vivant pendant l'appel.
//
//go:uintptrescapes
func (s *Steam) appel(n string, a ...uintptr) uintptr {
	p := s.procs[n]
	if p == nil {
		p = s.dll.MustFindProc(n)
		s.procs[n] = p
	}
	r, _, _ := p.Call(a...)
	return r
}

//go:uintptrescapes
func (s *Steam) vrai(n string, a ...uintptr) bool { return s.appel(n, a...)&0xff != 0 }

func ptr(r uintptr) unsafe.Pointer { return *(*unsafe.Pointer)(unsafe.Pointer(&r)) } // mémoire de Steam, pas de Go

//go:uintptrescapes
func (s *Steam) texte(n string, a ...uintptr) string {
	r := s.appel(n, a...)
	if r == 0 {
		return ""
	}
	return windows.BytePtrToString((*byte)(ptr(r)))
}
func cstr(t string) uintptr {
	b, _ := windows.BytePtrFromString(t)
	retenir(b)
	return uintptr(unsafe.Pointer(b))
}

// Les chaînes doivent vivre le temps de l'appel ; on garde les dernières.
var gardees [64]*byte
var iGarde int

func retenir(b *byte) { gardees[iGarde%len(gardees)] = b; iGarde++ }

func (s *Steam) boucle(dll string) {
	runtime.LockOSThread()
	defer close(s.fini)
	os.Setenv("SteamAppId", AppID)
	os.Setenv("SteamGameId", AppID)
	s.connecter(dll)
	t := time.NewTicker(7 * time.Millisecond)
	defer t.Stop()
	for {
		select {
		case f := <-s.taches:
			if f == nil {
				if s.pret {
					s.quitter()
					s.appel("SteamAPI_Shutdown")
				}
				return
			}
			f()
		case <-t.C:
			if s.pret {
				s.rappels()
				s.recevoir()
				if s.salon != 0 && time.Since(s.dernier) > 500*time.Millisecond {
					s.recenser()
					if !s.limiteCle.IsZero() && time.Now().After(s.limiteCle) {
						s.limiteCle = time.Time{}
						s.quitter()
						if s.parCode {
							s.echec("Ce code n'est pas le bon, ou la partie est finie.")
						} else {
							s.echec("Cette partie est privée. Demande le code à celui qui t'invite.")
						}
					}
				}
			}
		}
	}
}

func (s *Steam) etat(err string) {
	s.emettre(map[string]any{"t": "steam", "pret": s.pret, "nom": s.nom, "id": texteID(s.moi), "erreur": err})
}
func texteID(id uint64) string { return strconv.FormatUint(id, 10) }

func (s *Steam) connecter(dll string) {
	if s.pret {
		s.etat("")
		return
	}
	if s.dll == nil {
		d, err := windows.LoadDLL(dll)
		if err != nil {
			s.etat("Le module Steam ne se charge pas.")
			return
		}
		s.dll = d
	}
	var m [1024]byte
	if r := int32(s.appel("SteamAPI_InitFlat", uintptr(unsafe.Pointer(&m[0])))); r != 0 {
		fmt.Printf("steam : %d %s\n", r, windows.ByteSliceToString(m[:]))
		t := "Ouvre Steam et connecte-toi pour jouer en ligne." // pas installé, pas lancé ou pas connecté
		if r == 3 {
			t = "Mets Steam à jour pour jouer en ligne."
		}
		s.etat(t)
		return
	}
	s.appel("SteamAPI_ManualDispatch_Init")
	s.tuyau = s.appel("SteamAPI_GetHSteamPipe")
	s.user, s.amis, s.mm = s.appel("SteamAPI_SteamUser_v023"), s.appel("SteamAPI_SteamFriends_v018"), s.appel("SteamAPI_SteamMatchmaking_v009")
	s.msg, s.utils, s.ruser = s.appel("SteamAPI_SteamNetworkingMessages_SteamAPI_v002"), s.appel("SteamAPI_SteamUtils_v010"), s.appel("SteamAPI_SteamNetworkingUtils_SteamAPI_v004")
	if s.user == 0 || s.amis == 0 || s.mm == 0 || s.msg == 0 || s.utils == 0 || s.ruser == 0 {
		s.appel("SteamAPI_Shutdown")
		s.etat("Mets Steam à jour pour jouer en ligne.")
		return
	}
	s.appel("SteamAPI_ISteamNetworkingUtils_InitRelayNetworkAccess", s.ruser)
	s.moi = uint64(s.appel("SteamAPI_ISteamUser_GetSteamID", s.user))
	s.nom = s.texte("SteamAPI_ISteamFriends_GetPersonaName", s.amis)
	s.pret = true
	s.etat("")
}

// ---------- rappels de Steam ----------
func (s *Steam) rappels() {
	s.appel("SteamAPI_ManualDispatch_RunFrame", s.tuyau)
	var c struct {
		user, num int32
		p         unsafe.Pointer
		n         int32
		_         int32
	}
	for i := 0; i < 200 && s.vrai("SteamAPI_ManualDispatch_GetNextCallback", s.tuyau, uintptr(unsafe.Pointer(&c))); i++ {
		b := slices.Clone(unsafe.Slice((*byte)(c.p), c.n))
		if c.num == cbFini && len(b) >= 16 {
			h, num, n := binary.LittleEndian.Uint64(b), binary.LittleEndian.Uint32(b[8:]), binary.LittleEndian.Uint32(b[12:])
			if f := s.attente[h]; f != nil && n > 0 && n < 1<<16 {
				delete(s.attente, h)
				r := make([]byte, n)
				var rate uint8
				ok := s.vrai("SteamAPI_ManualDispatch_GetAPICallResult", s.tuyau, uintptr(h), uintptr(unsafe.Pointer(&r[0])), uintptr(n), uintptr(num), uintptr(unsafe.Pointer(&rate)))
				s.appel("SteamAPI_ManualDispatch_FreeLastCallback", s.tuyau)
				f(r, !ok || rate != 0)
				continue
			}
		}
		s.appel("SteamAPI_ManualDispatch_FreeLastCallback", s.tuyau)
		s.rappel(int(c.num), b)
	}
}

func (s *Steam) rappel(num int, b []byte) {
	u64 := func(i int) uint64 {
		if len(b) < i+8 {
			return 0
		}
		return binary.LittleEndian.Uint64(b[i:])
	}
	switch num {
	case cbSession: // quelqu'un veut nous parler : seulement s'il est dans la partie
		if len(b) >= 16 && binary.LittleEndian.Uint32(b) == 16 && s.salon != 0 {
			id := u64(8)
			if s.membres[id] == nil {
				s.recenser()
			}
			if s.membres[id] != nil {
				s.appel("SteamAPI_ISteamNetworkingMessages_AcceptSessionWithUser", s.msg, uintptr(unsafe.Pointer(ident(id))))
			}
		}
	case cbSalonBouge:
		if s.salon != 0 && u64(0) == s.salon {
			s.recenser()
		}
	case cbSalonExpulse, cbDeconnecte:
		if s.salon != 0 {
			s.quitter()
			s.emettre(map[string]any{"t": "perdu", "texte": "Connexion à Steam perdue"})
		}
	case cbInvitation: // le joueur a accepté une invitation dans Steam
		if id := u64(0); id != 0 && id != s.salon {
			s.rejoindre(id, nil)
		}
	}
}

func (s *Steam) attendre(h uintptr, f func([]byte, bool)) {
	if h == 0 {
		f(nil, true)
		return
	}
	s.attente[uint64(h)] = f
}

// ---------- parties ----------
func (s *Steam) echec(t string) { s.emettre(map[string]any{"t": "echec", "texte": t}) }

func (s *Steam) donnee(salon uint64, k string) string {
	return s.texte("SteamAPI_ISteamMatchmaking_GetLobbyData", s.mm, uintptr(salon), cstr(k))
}

// Creer ouvre une partie. visible : "code" (privée), "amis" ou "tous".
func (s *Steam) Creer(visible, carte, proto string) {
	s.faire(func() {
		if !s.pret {
			s.etat("Ouvre Steam pour jouer en ligne.")
			return
		}
		s.quitter()
		typ := map[string]uintptr{"amis": 1, "tous": 2}[visible]
		if typ == 0 {
			typ = 3 // invisible : absente des listes et des profils
		}
		s.attendre(s.appel("SteamAPI_ISteamMatchmaking_CreateLobby", s.mm, typ, Places), func(b []byte, rate bool) {
			if rate || len(b) < 16 || binary.LittleEndian.Uint32(b) != 1 {
				s.echec("Steam n'a pas pu créer la partie. Réessaie dans un instant.")
				return
			}
			id := binary.LittleEndian.Uint64(b[8:])
			var secret []byte
			if typ == 3 {
				secret = NouveauSecret()
			}
			prive := "0"
			if secret != nil {
				prive = "1"
			}
			for k, v := range map[string]string{"jeu": marque, "proto": proto, "carte": carte, "hote": s.nom, "prive": prive} {
				s.appel("SteamAPI_ISteamMatchmaking_SetLobbyData", s.mm, uintptr(id), cstr(k), cstr(v))
			}
			s.entrer(id, secret, carte, proto, true)
		})
	})
}

func (s *Steam) RejoindreCode(code, proto string) {
	s.faire(func() {
		id, secret, err := LireCode(code)
		if err != nil {
			s.echec("Ce code n'est pas valide : " + err.Error() + ".")
			return
		}
		s.proto = proto
		s.rejoindre(id, secret)
	})
}
func (s *Steam) Rejoindre(id, proto string) {
	s.faire(func() {
		if n, err := strconv.ParseUint(id, 10, 64); err == nil {
			s.proto = proto
			s.rejoindre(n, nil)
		}
	})
}

func (s *Steam) rejoindre(id uint64, secret []byte) {
	if !s.pret {
		s.etat("Ouvre Steam pour jouer en ligne.")
		return
	}
	s.quitter()
	s.attendre(s.appel("SteamAPI_ISteamMatchmaking_JoinLobby", s.mm, uintptr(id)), func(b []byte, rate bool) {
		sortir := func(t string) {
			s.appel("SteamAPI_ISteamMatchmaking_LeaveLobby", s.mm, uintptr(id))
			s.echec(t)
		}
		if rate || len(b) < 20 || binary.LittleEndian.Uint64(b) != id {
			s.echec("Partie introuvable.")
			return
		}
		if r := binary.LittleEndian.Uint32(b[16:]); r != 1 {
			s.echec(map[uint32]string{2: "Cette partie n'existe plus.", 4: "Cette partie est pleine."}[r] + map[bool]string{true: "Impossible d'entrer dans cette partie."}[r != 2 && r != 4])
			return
		}
		if s.donnee(id, "jeu") != marque {
			sortir("Ce salon n'est pas une partie de HARM.")
			return
		}
		if p := s.donnee(id, "proto"); s.proto != "" && p != s.proto {
			sortir("Vous n'avez pas la même version du jeu. Mettez tous à jour.")
			return
		}
		s.entrer(id, secret, s.donnee(id, "carte"), s.proto, false)
	})
}

func (s *Steam) entrer(id uint64, secret []byte, carte, proto string, hote bool) {
	s.salon, s.secret, s.carte, s.proto, s.membres, s.invites, s.code, s.cle = id, secret, carte, proto, map[uint64]*membre{}, map[uint64]bool{}, "", nil
	if secret != nil {
		s.cle = Cle(secret, id)
		s.code, _ = EcrireCode(id, secret)
	}
	if !hote && s.prive() { // on n'entre qu'après une preuve valide : le code est bon et quelqu'un le connaît aussi
		s.parCode = secret != nil
		s.limiteCle = time.Now().Add(12 * time.Second)
		s.recenser()
		return
	}
	s.recenser()
	s.annoncer()
}
func (s *Steam) annoncer() {
	s.limiteCle = time.Time{}
	s.emettre(map[string]any{"t": "salon", "carte": s.carte, "code": s.code, "moi": texteID(s.moi)})
	s.dire()
}
func (s *Steam) prive() bool { return s.donnee(s.salon, "prive") == "1" }

func (s *Steam) Quitter() { s.faire(s.quitter) }
func (s *Steam) quitter() {
	if s.salon == 0 {
		return
	}
	for id := range s.membres {
		s.appel("SteamAPI_ISteamNetworkingMessages_CloseSessionWithUser", s.msg, uintptr(unsafe.Pointer(ident(id))))
	}
	s.appel("SteamAPI_ISteamMatchmaking_LeaveLobby", s.mm, uintptr(s.salon))
	s.salon, s.secret, s.cle, s.membres, s.code, s.limiteCle = 0, nil, nil, nil, "", time.Time{}
}

// recenser relit la liste des membres chez Steam, seule source de confiance.
func (s *Steam) recenser() {
	s.dernier = time.Now()
	vus, change, prive := map[uint64]bool{}, false, s.prive()
	n := int(int32(s.appel("SteamAPI_ISteamMatchmaking_GetNumLobbyMembers", s.mm, uintptr(s.salon))))
	for i := range min(n, 250) {
		id := uint64(s.appel("SteamAPI_ISteamMatchmaking_GetLobbyMemberByIndex", s.mm, uintptr(s.salon), uintptr(i)))
		if id == 0 || id == s.moi {
			continue
		}
		vus[id] = true
		m := s.membres[id]
		if m == nil {
			m = &membre{ok: !prive, invite: s.invites[id]}
			s.membres[id] = m
			change = true
		}
		if nom := s.texte("SteamAPI_ISteamFriends_GetFriendPersonaName", s.amis, uintptr(id)); nom != m.nom {
			m.nom, change = nom, true
		}
		if !m.ok && s.cle != nil {
			s.envoyer(id, append([]byte{mSalut}, Preuve(s.cle, s.salon, s.moi, id)...), fiable)
		}
		if m.invite && !m.ok && s.secret != nil { // invité par moi : je lui confie le code
			s.envoyer(id, append([]byte{mCle}, s.secret...), fiable)
		}
	}
	for id := range s.membres {
		if !vus[id] {
			delete(s.membres, id)
			s.appel("SteamAPI_ISteamNetworkingMessages_CloseSessionWithUser", s.msg, uintptr(unsafe.Pointer(ident(id))))
			change = true
		}
	}
	if change {
		s.dire()
	}
}
func (s *Steam) dire() {
	if !s.limiteCle.IsZero() {
		return
	}
	l := []Membre{}
	for id, m := range s.membres {
		if m.ok {
			l = append(l, Membre{texteID(id), m.nom})
		}
	}
	slices.SortFunc(l, func(a, b Membre) int { return strings.Compare(a.ID, b.ID) })
	s.emettre(map[string]any{"t": "membres", "l": l})
}

// ---------- messages ----------
func (s *Steam) envoyer(id uint64, b []byte, mode uintptr) {
	s.appel("SteamAPI_ISteamNetworkingMessages_SendMessageToUser", s.msg, uintptr(unsafe.Pointer(ident(id))), uintptr(unsafe.Pointer(&b[0])), uintptr(len(b)), mode, canal)
}

// Etat diffuse l'état du joueur aux membres reconnus.
func (s *Steam) Etat(j json.RawMessage) {
	if len(j) == 0 || len(j) > MaxMessage-1 {
		return
	}
	s.faire(func() {
		if s.salon == 0 || !s.envoiMax.Prendre(time.Now(), 40, 60) {
			return
		}
		b := append([]byte{mEtat}, j...)
		for id, m := range s.membres {
			if m.ok {
				s.envoyer(id, b, rapide)
			}
		}
	})
}

func (s *Steam) recevoir() {
	var l [32]unsafe.Pointer
	for range 8 {
		n := int(int32(s.appel("SteamAPI_ISteamNetworkingMessages_ReceiveMessagesOnChannel", s.msg, canal, uintptr(unsafe.Pointer(&l[0])), uintptr(len(l)))))
		for i := range max(0, n) {
			p := l[i]
			d, t := *(*unsafe.Pointer)(p), *(*int32)(unsafe.Add(p, 8))
			typ, id := *(*int32)(unsafe.Add(p, 16)), *(*uint64)(unsafe.Add(p, 24))
			var b []byte
			if typ == 16 && t > 0 && t <= MaxMessage {
				b = slices.Clone(unsafe.Slice((*byte)(d), t))
			}
			s.appel("SteamAPI_SteamNetworkingMessage_t_Release", uintptr(p))
			if b != nil {
				s.traiter(id, b)
			}
		}
		if n < len(l) {
			return
		}
	}
}

func (s *Steam) traiter(id uint64, b []byte) {
	m := s.membres[id]
	if s.salon == 0 || m == nil || !m.seau.Prendre(time.Now(), 60, 120) {
		return
	}
	switch b[0] {
	case mSalut, mReponse:
		if s.cle == nil || !PreuveValide(b[1:], s.cle, s.salon, id, s.moi) {
			return
		}
		if !m.ok {
			m.ok = true
			if !s.limiteCle.IsZero() {
				s.annoncer()
			}
			s.dire()
		}
		if b[0] == mSalut {
			s.envoyer(id, append([]byte{mReponse}, Preuve(s.cle, s.salon, s.moi, id)...), fiable)
		}
	case mCle:
		if s.secret == nil && len(b) == 7 && s.prive() {
			s.secret = b[1:]
			s.cle = Cle(s.secret, s.salon)
			s.code, _ = EcrireCode(s.salon, s.secret)
			s.recenser() // la partie s'ouvre quand la preuve de l'autre est vérifiée
		}
	case mEtat:
		if m.ok && len(b) > 2 && b[1] == '{' && json.Valid(b[1:]) {
			s.emettre(map[string]any{"t": "etat", "id": texteID(id), "s": json.RawMessage(b[1:])})
		}
	}
}

// ---------- listes ----------
type Partie struct {
	ID    string `json:"id"`
	Hote  string `json:"hote"`
	Carte string `json:"carte"`
	N     int    `json:"n"`
	Ami   bool   `json:"ami"`
}

func (s *Steam) Lister(proto string) {
	s.faire(func() {
		if !s.pret {
			return
		}
		s.proto = proto
		amis := map[uint64]bool{}
		for _, id := range s.listeAmis() { // les parties « amis » ne sont pas dans la liste publique
			var g [24]byte
			if s.vrai("SteamAPI_ISteamFriends_GetFriendGamePlayed", s.amis, uintptr(id), uintptr(unsafe.Pointer(&g[0]))) {
				if l := binary.LittleEndian.Uint64(g[16:]); l != 0 && strconv.Itoa(int(binary.LittleEndian.Uint32(g[:])&0xffffff)) == AppID {
					amis[l] = true
					s.appel("SteamAPI_ISteamMatchmaking_RequestLobbyData", s.mm, uintptr(l))
				}
			}
		}
		s.appel("SteamAPI_ISteamMatchmaking_AddRequestLobbyListStringFilter", s.mm, cstr("jeu"), cstr(marque), 0)
		s.appel("SteamAPI_ISteamMatchmaking_AddRequestLobbyListStringFilter", s.mm, cstr("proto"), cstr(proto), 0)
		s.appel("SteamAPI_ISteamMatchmaking_AddRequestLobbyListDistanceFilter", s.mm, 3)
		s.appel("SteamAPI_ISteamMatchmaking_AddRequestLobbyListResultCountFilter", s.mm, 20)
		s.attendre(s.appel("SteamAPI_ISteamMatchmaking_RequestLobbyList", s.mm), func(b []byte, rate bool) {
			l, vus := []Partie{}, map[uint64]bool{}
			ajouter := func(id uint64) {
				if id == 0 || vus[id] || s.donnee(id, "jeu") != marque || s.donnee(id, "proto") != proto || s.donnee(id, "prive") != "0" {
					return
				}
				vus[id] = true
				l = append(l, Partie{texteID(id), s.donnee(id, "hote"), s.donnee(id, "carte"), int(int32(s.appel("SteamAPI_ISteamMatchmaking_GetNumLobbyMembers", s.mm, uintptr(id)))), amis[id]})
			}
			for id := range amis {
				ajouter(id)
			}
			if !rate && len(b) >= 4 {
				for i := range min(20, binary.LittleEndian.Uint32(b)) {
					ajouter(uint64(s.appel("SteamAPI_ISteamMatchmaking_GetLobbyByIndex", s.mm, uintptr(i))))
				}
			}
			s.emettre(map[string]any{"t": "parties", "l": l})
		})
	})
}

func (s *Steam) listeAmis() (l []uint64) {
	for i := range min(2000, int(int32(s.appel("SteamAPI_ISteamFriends_GetFriendCount", s.amis, 4)))) {
		l = append(l, uint64(s.appel("SteamAPI_ISteamFriends_GetFriendByIndex", s.amis, uintptr(i), 4)))
	}
	return
}

func (s *Steam) Amis() {
	s.faire(func() {
		if !s.pret {
			return
		}
		l := []Membre{}
		for _, id := range s.listeAmis() {
			if s.appel("SteamAPI_ISteamFriends_GetFriendPersonaState", s.amis, uintptr(id))&0xffffffff != 0 && s.membres[id] == nil {
				l = append(l, Membre{texteID(id), s.texte("SteamAPI_ISteamFriends_GetFriendPersonaName", s.amis, uintptr(id))})
			}
		}
		slices.SortFunc(l, func(a, b Membre) int { return strings.Compare(strings.ToLower(a.Nom), strings.ToLower(b.Nom)) })
		s.emettre(map[string]any{"t": "amis", "l": l[:min(60, len(l))]})
	})
}

func (s *Steam) Inviter(id string) {
	s.faire(func() {
		n, err := strconv.ParseUint(id, 10, 64)
		if err != nil || s.salon == 0 || !slices.Contains(s.listeAmis(), n) {
			return
		}
		s.invites[n] = true
		s.emettre(map[string]any{"t": "invite", "id": id, "ok": s.vrai("SteamAPI_ISteamMatchmaking_InviteUserToLobby", s.mm, uintptr(s.salon), uintptr(n))})
	})
}

func (s *Steam) Reessayer(dll string) { s.faire(func() { s.connecter(dll) }) }
