// Package steam : parties en ligne par le réseau de Steam.
//
// Steam chiffre chaque connexion, garantit l'identité de l'expéditeur et relaie le trafic (les adresses IP ne sont pas échangées).
// Par-dessus : seuls les membres de la partie sont écoutés, et une partie privée exige la preuve du code.
package steam

import (
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"strings"
	"time"
)

const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ" // sans I, L, O, U
const hautSalon = uint64(0x01860000) << 32          // partie fixe de l'identifiant d'un salon Steam

// Code d'une partie privée : numéro du salon (32 bits) + secret (48 bits), soit 16 caractères.
func EcrireCode(salon uint64, secret []byte) (string, error) {
	if salon&0xffffffff00000000 != hautSalon || len(secret) != 6 {
		return "", errors.New("salon inattendu")
	}
	var b [10]byte
	binary.BigEndian.PutUint32(b[:4], uint32(salon))
	copy(b[4:], secret)
	var s strings.Builder
	var acc uint64
	n := 0
	for _, o := range b {
		acc = acc<<8 | uint64(o)
		for n += 8; n >= 5; n -= 5 {
			if s.Len()%5 == 4 {
				s.WriteByte('-')
			}
			s.WriteByte(alphabet[acc>>(n-5)&31])
		}
	}
	return s.String(), nil
}

func LireCode(t string) (salon uint64, secret []byte, err error) {
	var b []byte
	var acc uint64
	n, k := 0, 0
	for _, r := range strings.NewReplacer("O", "0", "I", "1", "L", "1", "-", "", " ", "").Replace(strings.ToUpper(strings.TrimSpace(t))) {
		i := strings.IndexRune(alphabet, r)
		if i < 0 {
			return 0, nil, errors.New("code invalide")
		}
		acc = acc<<5 | uint64(i)
		k++
		if n += 5; n >= 8 {
			n -= 8
			b = append(b, byte(acc>>n))
		}
	}
	if k != 16 || len(b) != 10 {
		return 0, nil, errors.New("un code fait 16 caractères")
	}
	return hautSalon | uint64(binary.BigEndian.Uint32(b)), b[4:], nil
}

func NouveauSecret() []byte { b := make([]byte, 6); rand.Read(b); return b }

// Cle durcit le secret du code : l'essayer au hasard à partir d'une preuve captée prendrait des millénaires.
func Cle(secret []byte, salon uint64) []byte {
	k, err := pbkdf2.Key(sha256.New, string(secret), binary.BigEndian.AppendUint64([]byte("harm-cle-v1"), salon), 200_000, 32)
	if err != nil {
		panic(err)
	}
	return k
}

// Preuve : montre qu'on connaît le code sans l'envoyer. Liée au salon et aux deux joueurs, donc inutilisable par un autre.
func Preuve(secret []byte, salon, de, vers uint64) []byte {
	h := hmac.New(sha256.New, secret)
	h.Write([]byte("harm-partie-v1"))
	for _, v := range []uint64{salon, de, vers} {
		binary.Write(h, binary.BigEndian, v)
	}
	return h.Sum(nil)
}
func PreuveValide(p, secret []byte, salon, de, vers uint64) bool {
	return hmac.Equal(p, Preuve(secret, salon, de, vers))
}

// Seau limite le débit accepté d'un joueur.
type Seau struct {
	reste float64
	quand time.Time
}

func (s *Seau) Prendre(t time.Time, parSeconde, reserve float64) bool {
	if s.quand.IsZero() {
		s.reste = reserve
	} else {
		s.reste = min(reserve, s.reste+t.Sub(s.quand).Seconds()*parSeconde)
	}
	s.quand = t
	if s.reste < 1 {
		return false
	}
	s.reste--
	return true
}
