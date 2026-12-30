// Package maj : format des mises à jour, signature et vérification.
//
// Une version = un manifeste signé (Ed25519) qui donne la taille et l'empreinte SHA-256 de chaque fichier.
// Le client n'exécute rien qui ne soit pas couvert par une signature valide, même si l'hébergement est piraté.
package maj

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
	"regexp"
	"strconv"
	"strings"
)

const (
	contexte     = "harm-maj-v1\n" // empêche de réutiliser une signature faite pour autre chose
	MaxManifeste = 64 << 10
	MaxFichier   = 64 << 20
)

type Fichier struct {
	Nom    string `json:"nom"`
	Sha256 string `json:"sha256"`
	Taille int64  `json:"taille"`
}

type Manifeste struct {
	Format  int      `json:"format"`
	Version string   `json:"version"`
	Notes   []string `json:"notes"`
	Jeu     Fichier  `json:"jeu"`
	// Client n'est remplacé que si sa version augmente.
	Client        Fichier `json:"client"`
	VersionClient string  `json:"versionClient"`
}

type enveloppe struct {
	Manifeste string `json:"manifeste"`
	Signature string `json:"signature"`
}

var reVersion = regexp.MustCompile(`^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$`)
var reNom = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$`)

// Numero transforme "1.4.2" en nombre comparable.
func Numero(v string) (int, error) {
	m := reVersion.FindStringSubmatch(v)
	if m == nil {
		return 0, fmt.Errorf("version invalide : %q (attendu : 1.2.3)", v)
	}
	a, _ := strconv.Atoi(m[1])
	b, _ := strconv.Atoi(m[2])
	c, _ := strconv.Atoi(m[3])
	return a*1_000_000 + b*1_000 + c, nil
}

// PlusRecent dit si a > b. Une version illisible n'est jamais plus récente.
func PlusRecent(a, b string) bool {
	x, e1 := Numero(a)
	y, e2 := Numero(b)
	return e1 == nil && e2 == nil && x > y
}

func Empreinte(nom string, b []byte) Fichier {
	h := sha256.Sum256(b)
	return Fichier{Nom: nom, Sha256: hex.EncodeToString(h[:]), Taille: int64(len(b))}
}

func (f Fichier) Verifier(b []byte) error {
	if g := Empreinte(f.Nom, b); g.Taille != f.Taille || g.Sha256 != f.Sha256 {
		return fmt.Errorf("%s ne correspond pas à la version signée", f.Nom)
	}
	return nil
}

func Signer(m Manifeste, cle ed25519.PrivateKey) ([]byte, error) {
	if err := m.valider(); err != nil {
		return nil, err
	}
	b, err := json.Marshal(m)
	if err != nil {
		return nil, err
	}
	s := ed25519.Sign(cle, append([]byte(contexte), b...))
	return json.Marshal(enveloppe{base64.StdEncoding.EncodeToString(b), base64.StdEncoding.EncodeToString(s)})
}

// Ouvrir vérifie la signature AVANT de lire le contenu.
func Ouvrir(brut []byte, cle ed25519.PublicKey) (m Manifeste, err error) {
	var e enveloppe
	if len(brut) > MaxManifeste {
		return m, errors.New("manifeste trop gros")
	}
	if err = json.Unmarshal(brut, &e); err != nil {
		return m, errors.New("manifeste illisible")
	}
	b, e1 := base64.StdEncoding.DecodeString(e.Manifeste)
	s, e2 := base64.StdEncoding.DecodeString(e.Signature)
	if e1 != nil || e2 != nil || len(cle) != ed25519.PublicKeySize || !ed25519.Verify(cle, append([]byte(contexte), b...), s) {
		return m, errors.New("signature invalide")
	}
	if err = json.Unmarshal(b, &m); err != nil {
		return m, err
	}
	return m, m.valider()
}

func (m Manifeste) valider() error {
	if m.Format != 1 {
		return errors.New("format de mise à jour inconnu : télécharge le nouveau client")
	}
	for _, v := range []string{m.Version, m.VersionClient} {
		if _, err := Numero(v); err != nil {
			return err
		}
	}
	for _, f := range []Fichier{m.Jeu, m.Client} {
		if !reNom.MatchString(f.Nom) || f.Taille <= 0 || f.Taille > MaxFichier || len(f.Sha256) != 64 {
			return fmt.Errorf("fichier invalide dans le manifeste : %q", f.Nom)
		}
	}
	return nil
}

// Paquet : le jeu, gardé en mémoire.
type Paquet map[string][]byte

func LirePaquet(b []byte) (Paquet, error) {
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return nil, err
	}
	p, total := Paquet{}, int64(0)
	for _, f := range z.File {
		n := f.Name
		if f.FileInfo().IsDir() {
			continue
		}
		if n != path.Clean(n) || strings.HasPrefix(n, "/") || strings.HasPrefix(n, "..") || strings.ContainsAny(n, "\\:") {
			return nil, fmt.Errorf("nom de fichier refusé : %q", n)
		}
		r, err := f.Open()
		if err != nil {
			return nil, err
		}
		c, err := io.ReadAll(io.LimitReader(r, MaxFichier-total+1))
		r.Close()
		if err != nil {
			return nil, err
		}
		if total += int64(len(c)); total > MaxFichier {
			return nil, errors.New("paquet trop gros")
		}
		p[n] = c
	}
	if p["index.html"] == nil {
		return nil, errors.New("paquet sans index.html")
	}
	return p, nil
}
