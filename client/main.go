//go:build windows

// HARM : client léger. Une fenêtre, le moteur web de Windows, et le réseau de Steam pour jouer en ligne.
package main

import (
	"context"
	"encoding/json"
	"log"
	"mime"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"

	"harm/interne/maj"
	"harm/interne/steam"
)

const origine = "https://harm.localhost" // servi depuis la mémoire : aucun port n'est ouvert

// La page n'a le droit de charger que ce qui vient du client. Rien ne peut être envoyé ailleurs.
const politique = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'"

// pontJS donne à la page l'objet `hote`, seul lien avec le client.
const pontJS = `(()=>{if(top!==self||location.origin!=="` + origine + `")return;const F={},w=chrome.webview;w.addEventListener("message",e=>{if(typeof e.data!=="string"||!e.data.startsWith('{"h":1,'))return;const m=JSON.parse(e.data).m;for(const f of F[m.t]||[])f(m)});Object.defineProperty(window,"hote",{value:Object.freeze({dire:(c,o)=>w.postMessage(JSON.stringify({...o,c})),sur:(t,f)=>{(F[t]||=[]).push(f)}})})})()`

type appli struct {
	f       *fenetre
	steam   *steam.Steam
	maj     *maj.Client
	verrou  sync.Mutex
	jeu     maj.Paquet
	version string
	notes   []string
	etat    map[string]any
	steamE  any
	encours bool
	dll     string
	vue     *edge.ICoreWebView2 // connue dès le premier message de la page
}

func main() {
	runtime.LockOSThread()
	dossier := filepath.Join(os.Getenv("LOCALAPPDATA"), "HARM")
	a := &appli{maj: &maj.Client{Source: sourceMaj, Cle: clePublique(), Dossier: dossier}}
	navigateur, options, dll := reglages(a.maj)
	dossier = a.maj.Dossier
	os.MkdirAll(dossier, 0o700)
	if j, err := os.Create(filepath.Join(dossier, "journal.txt")); err == nil {
		os.Stdout, os.Stderr = j, j
		log.SetOutput(j)
	}
	log.Println("client", versionClient())
	if !attendreAncien(filepath.Join(dossier, "profil")) {
		return
	}
	if exe, err := os.Executable(); err == nil {
		os.Remove(exe + ".vieux")
	}
	if v, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(navigateur); err != nil || v == "" {
		texte := "WebView2, Microsoft's web engine, is missing (it comes with Windows 11).\n\nThe download page will open: install it, then start HARM again."
		if l, _, _ := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetUserDefaultUILanguage").Call(); l&0x3ff == 0x0c {
			texte = "Il manque WebView2, le moteur web de Microsoft (déjà présent sur Windows 11).\n\nLa page de téléchargement va s'ouvrir : installe-le, puis relance HARM."
		}
		boite(texte)
		windows.ShellExecute(0, u16("open"), u16("https://go.microsoft.com/fwlink/p/?LinkId=2124703"), nil, nil, 1)
		return
	}

	// le jeu : la version installée si elle est intacte et plus récente que celle livrée avec le client
	a.jeu, a.version = paquetDorigine()
	if m, p, ok := a.maj.Installe(); ok && maj.PlusRecent(m.Version, a.version) {
		a.jeu, a.version, a.notes = p, m.Version, m.Notes
	} else if ok && m.Version == a.version {
		a.notes = m.Notes
	}
	a.etat = map[string]any{"t": "maj", "etat": "cherche"}

	a.f = ouvrirFenetre("HARM")
	w := edge.NewChromium()
	a.f.web = w
	w.SetErrorCallback(func(err error) { log.Println("webview :", err) })
	w.DataPath = filepath.Join(dossier, "profil")
	w.BrowserPath = navigateur
	w.AdditionalBrowserArgs = append([]string{"--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"}, options...)
	w.SetGlobalPermission(edge.CoreWebView2PermissionStateDeny) // ni micro, ni caméra, ni position
	w.WebResourceRequestedCallback = a.servir
	w.MessageCallback = func(t string, s *edge.ICoreWebView2, _ *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		if src, err := s.GetSource(); err == nil && strings.HasPrefix(src, origine+"/") && len(t) < 1<<16 && !strings.HasPrefix(t, `{"h":1,`) {
			a.vue = s
			a.commande(t)
		}
	}
	w.ContainsFullScreenElementChangedCallback = func(s *edge.ICoreWebView2, _ *edge.ICoreWebView2ContainsFullScreenElementChangedEventArgs) {
		if v, err := s.GetContainsFullScreenElement(); err == nil && v != a.f.pleine {
			a.f.basculer()
		}
	}
	w.AcceleratorKeyCallback = func(k uint) bool {
		if k == 0x7A { // F11
			a.f.surFil(a.f.basculer)
			return true
		}
		return false
	}
	w.ProcessFailedCallback = func(*edge.ICoreWebView2, *edge.ICoreWebView2ProcessFailedEventArgs) {
		log.Println("le moteur web s'est arrêté")
		a.f.surFil(func() { w.Navigate(origine + "/lanceur/") })
	}
	w.Embed(a.f.h)
	if r, err := w.GetSettings(); err == nil {
		dev := len(options) > 0
		r.PutAreDevToolsEnabled(dev)
		r.PutAreDefaultContextMenusEnabled(false)
		r.PutAreBrowserAcceleratorKeysEnabled(false) // Ctrl+W, F5… ne doivent pas couper une partie
		r.PutIsStatusBarEnabled(false)
		r.PutIsZoomControlEnabled(false)
		r.PutIsPinchZoomEnabled(false)
		r.PutIsSwipeNavigationEnabled(false)
		r.PutAreHostObjectsAllowed(false)
		r.PutIsBuiltInErrorPageEnabled(false)
	}
	w.SetBackgroundColour(0x14, 0x0c, 0x1c, 255)
	w.AddWebResourceRequestedFilter("*", edge.COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)
	w.Init(pontJS)
	a.f.pret = true
	w.Resize()
	// Init est asynchrone : on passe par une page vide pour que le pont existe dès le premier vrai chargement
	var depart sync.Once
	w.NavigationCompletedCallback = func(*edge.ICoreWebView2, *edge.ICoreWebView2NavigationCompletedEventArgs) {
		depart.Do(func() { a.f.surFil(func() { w.Navigate(origine + "/lanceur/"); w.Focus() }) })
	}
	w.Navigate("about:blank")

	if a.dll = dll; dll == "" {
		a.dll = filepath.Join(dossier, "steam_api64.dll")
		if b, err := os.ReadFile(a.dll); err != nil || maj.Empreinte("", b).Sha256 != maj.Empreinte("", dllSteam).Sha256 {
			if err := maj.Ecrire(a.dll, dllSteam); err != nil {
				log.Println("dll steam :", err)
			}
		}
	}
	a.steam = steam.Demarrer(a.dll, func(v any) {
		if m, ok := v.(map[string]any); ok && m["t"] == "steam" {
			a.verrou.Lock()
			a.steamE = v
			a.verrou.Unlock()
		}
		a.versPage(v)
	})
	a.f.fermer = func() { a.steam.Arreter() }
	go a.mettreAJour()
	a.f.boucle()
	os.Exit(0)
}

// attendreAncien laisse finir le client qui vient de nous relancer, puis le moteur web qui tient encore le profil.
func attendreAncien(profil string) bool {
	if len(os.Args) == 3 && os.Args[1] == "--apres" {
		if pid, err := strconv.ParseUint(os.Args[2], 10, 32); err == nil {
			if h, err := windows.OpenProcess(windows.SYNCHRONIZE, false, uint32(pid)); err == nil {
				windows.WaitForSingleObject(h, 10_000)
				windows.CloseHandle(h)
			}
		}
	}
	if !seul() {
		return false
	}
	verrou := filepath.Join(profil, "EBWebView", "lockfile")
	for range 50 {
		if _, err := os.Stat(verrou); err != nil || os.Remove(verrou) == nil {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	return true
}

func (a *appli) versPage(v any) {
	b, err := json.Marshal(map[string]any{"h": 1, "m": v})
	if err != nil {
		return
	}
	a.f.surFil(func() {
		if a.vue != nil {
			a.vue.PostWebMessageAsString(string(b))
		}
	})
}

// servir répond à toutes les requêtes de la page, depuis la mémoire ; le reste d'internet est refusé.
func (a *appli) servir(q *edge.ICoreWebView2WebResourceRequest, r *edge.ICoreWebView2WebResourceRequestedEventArgs) {
	adresse, _ := q.GetUri()
	if strings.HasPrefix(adresse, "blob:") || strings.HasPrefix(adresse, "data:") {
		return
	}
	code, raison, corps, typ := 403, "Forbidden", []byte{}, "text/plain"
	if u, err := url.Parse(adresse); err == nil && u.Scheme+"://"+u.Host == origine {
		code, raison = 404, "Not Found"
		n := strings.TrimPrefix(path.Clean("/"+u.Path), "/")
		if u.Path == "/" || u.Path == "/lanceur/" {
			n = path.Join(n, "index.html")
		}
		var b []byte
		if strings.HasPrefix(n, "lanceur/") {
			b, _ = lanceur.ReadFile(n)
		} else {
			a.verrou.Lock()
			b = a.jeu[n]
			a.verrou.Unlock()
		}
		if b != nil {
			code, raison, corps = 200, "OK", b
			if typ = map[string]string{".js": "text/javascript; charset=utf-8", ".html": "text/html; charset=utf-8", ".woff2": "font/woff2", ".css": "text/css; charset=utf-8"}[path.Ext(n)]; typ == "" {
				if typ = mime.TypeByExtension(path.Ext(n)); typ == "" {
					typ = "application/octet-stream"
				}
			}
		}
	}
	if len(corps) == 0 {
		corps = []byte(" ")
	}
	p, err := a.f.web.Environment().CreateWebResourceResponse(nil, code, raison, "Content-Type: "+typ+"\r\nContent-Security-Policy: "+politique+"\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Opener-Policy: same-origin\r\nCache-Control: no-store")
	if err != nil {
		log.Println("réponse :", err)
		return
	}
	// go-webview2 1.0.23 perd le contenu passé à CreateWebResourceResponse : on le pose après coup
	if err := p.PutByteContent(corps); err != nil {
		log.Println("contenu :", err)
	}
	r.PutResponse(p)
	p.Release()
}

// commande : la liste complète de ce que la page peut demander.
func (a *appli) commande(t string) {
	var c struct {
		C, Visible, Carte, Proto, Code, ID string
		S                                  json.RawMessage
	}
	if json.Unmarshal([]byte(t), &c) != nil {
		return
	}
	switch c.C {
	case "etat":
		a.verrou.Lock()
		v := map[string]any{"t": "infos", "version": a.version, "client": versionClient(), "notes": a.notes, "maj": a.etat, "steam": a.steamE}
		a.verrou.Unlock()
		a.versPage(v)
	case "maj":
		go a.mettreAJour()
	case "redemarrer":
		go a.redemarrer()
	case "plein":
		a.f.surFil(a.f.basculer)
	case "fermer":
		pPost.Call(a.f.h, 0x0010, 0, 0)
	case "steam":
		a.steam.Reessayer(a.dll)
	case "creer":
		a.steam.Creer(c.Visible, couper(c.Carte, 20), couper(c.Proto, 10))
	case "code":
		a.steam.RejoindreCode(couper(c.Code, 40), couper(c.Proto, 10))
	case "rejoindre":
		a.steam.Rejoindre(c.ID, couper(c.Proto, 10))
	case "quitter":
		a.steam.Quitter()
	case "parties":
		a.steam.Lister(couper(c.Proto, 10))
	case "amis":
		a.steam.Amis()
	case "inviter":
		a.steam.Inviter(c.ID)
	case "s":
		a.steam.Etat(c.S)
	}
}
func couper(s string, n int) string { return s[:min(n, len(s))] }

// ---------- mises à jour ----------
func (a *appli) direMaj(etat, texte string) {
	v := map[string]any{"t": "maj", "etat": etat, "texte": texte}
	a.verrou.Lock()
	a.etat = v
	a.verrou.Unlock()
	a.versPage(v)
	log.Println("maj :", etat, texte)
}

func (a *appli) mettreAJour() {
	a.verrou.Lock()
	if a.encours {
		a.verrou.Unlock()
		return
	}
	a.encours = true
	ici := a.version
	a.verrou.Unlock()
	defer func() { a.verrou.Lock(); a.encours = false; a.verrou.Unlock() }()
	a.direMaj("cherche", "")
	ctx, fin := context.WithTimeout(context.Background(), 10*time.Second)
	m, brut, err := a.maj.Chercher(ctx)
	fin()
	if err != nil {
		log.Println("maj :", err)
		if err.Error() == "signature invalide" {
			a.direMaj("erreur", "Mise à jour refusée : signature invalide")
		} else {
			a.direMaj("horsligne", "")
		}
		return
	}
	if maj.PlusRecent(m.Version, ici) { // jamais de retour en arrière
		a.direMaj("telecharge", m.Version)
		b, err := a.maj.Telecharger(context.Background(), m.Jeu)
		var p maj.Paquet
		if err == nil {
			p, err = maj.LirePaquet(b)
		}
		if err == nil {
			err = a.maj.Installer(brut, b)
		}
		if err != nil {
			log.Println("maj :", err)
			a.direMaj("erreur", "La mise à jour a échoué, tu joues à la version installée")
			return
		}
		a.verrou.Lock()
		a.jeu, a.version, a.notes = p, m.Version, m.Notes
		a.verrou.Unlock()
		a.commande(`{"c":"etat"}`)
	}
	if maj.PlusRecent(m.VersionClient, versionClient()) {
		a.direMaj("telecharge", "client "+m.VersionClient)
		b, err := a.maj.Telecharger(context.Background(), m.Client)
		if err == nil {
			var exe string
			if exe, err = os.Executable(); err == nil {
				err = maj.RemplacerExe(exe, b)
			}
		}
		if err != nil {
			log.Println("client :", err)
			a.direMaj("erreur", "Le nouveau client n'a pas pu être installé, retélécharge HARM.exe")
			return
		}
		a.direMaj("redemarrer", m.VersionClient)
		return
	}
	a.direMaj("ajour", "")
}

func (a *appli) redemarrer() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	a.steam.Arreter()
	if err := exec.Command(exe, "--apres", strconv.Itoa(os.Getpid())).Start(); err != nil {
		log.Println(err)
		return
	}
	pPost.Call(a.f.h, 0x0010, 0, 0)
}
