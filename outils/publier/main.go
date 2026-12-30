// publier : fabrique une version complète dans sortie/ (jeu, client, manifeste signé).
//
//	go run ./outils/publier 1.1.0
//
// La clé est lue dans HARM_CLE, sinon dans cle-privee.txt. Les nouveautés viennent de NOUVEAUTES.md.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"

	"harm/interne/maj"
)

const liens = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jacquard+24&family=VT323&display=swap">`

func main() {
	if err := publier(); err != nil {
		fmt.Fprintln(os.Stderr, "Erreur :", err)
		os.Exit(1)
	}
}

func publier() error {
	if len(os.Args) < 2 {
		return errors.New("donne un numéro de version, par exemple : go run ./outils/publier 1.1.0")
	}
	version := strings.TrimPrefix(os.Args[1], "v")
	if _, err := maj.Numero(version); err != nil {
		return err
	}
	cle, err := lireCle()
	if err != nil {
		return err
	}
	notes, err := nouveautes(version)
	if err != nil {
		return err
	}
	jeu, err := empaqueter("jeu")
	if err != nil {
		return err
	}
	if _, err := maj.LirePaquet(jeu); err != nil {
		return err
	}
	os.WriteFile("client/jeu.pak", jeu, 0o644)
	os.WriteFile("client/jeu.version", []byte(version+"\n"), 0o644)
	vc, err := os.ReadFile("client/VERSION")
	if err != nil {
		return err
	}
	if err := os.MkdirAll("sortie", 0o755); err != nil {
		return err
	}
	c := exec.Command("go", "build", "-trimpath", "-ldflags", "-s -w -H windowsgui", "-o", "sortie/HARM.exe", "./client")
	c.Env = append(os.Environ(), "GOOS=windows", "GOARCH=amd64", "CGO_ENABLED=0")
	c.Stdout, c.Stderr = os.Stdout, os.Stderr
	if err := c.Run(); err != nil {
		return err
	}
	exe, err := os.ReadFile("sortie/HARM.exe")
	if err != nil {
		return err
	}
	m := maj.Manifeste{Format: 1, Version: version, Notes: notes, VersionClient: strings.TrimSpace(string(vc)), Jeu: maj.Empreinte("jeu.pak", jeu), Client: maj.Empreinte("HARM.exe", exe)}
	b, err := maj.Signer(m, cle)
	if err != nil {
		return err
	}
	// la clé privée doit correspondre à celle que les clients connaissent
	pub, _ := os.ReadFile("client/cle.pub")
	p, _ := base64.StdEncoding.DecodeString(strings.TrimSpace(string(pub)))
	if _, err := maj.Ouvrir(b, p); err != nil {
		return errors.New("cette clé privée ne correspond pas à client/cle.pub")
	}
	if err := errors.Join(os.WriteFile("sortie/jeu.pak", jeu, 0o644), os.WriteFile("sortie/maj.json", b, 0o644)); err != nil {
		return err
	}
	fmt.Printf("Version %s prête dans sortie/ (jeu %d Ko, client %s : %.1f Mo)\n", version, len(jeu)>>10, m.VersionClient, float64(len(exe))/1e6)
	return nil
}

func lireCle() (ed25519.PrivateKey, error) {
	t := os.Getenv("HARM_CLE")
	if t == "" {
		b, err := os.ReadFile("cle-privee.txt")
		if err != nil {
			return nil, errors.New("clé privée introuvable (HARM_CLE ou cle-privee.txt)")
		}
		t = string(b)
	}
	g, err := base64.StdEncoding.DecodeString(strings.TrimSpace(t))
	if err != nil || len(g) != ed25519.SeedSize {
		return nil, errors.New("clé privée illisible")
	}
	return ed25519.NewKeyFromSeed(g), nil
}

// nouveautes lit les lignes « - … » sous le titre « ## 1.1.0 ».
func nouveautes(v string) (l []string, err error) {
	b, err := os.ReadFile("NOUVEAUTES.md")
	if err != nil {
		return nil, err
	}
	ici := false
	for _, t := range strings.Split(strings.ReplaceAll(string(b), "\r", ""), "\n") {
		if strings.HasPrefix(t, "## ") {
			ici = strings.TrimSpace(t[3:]) == v
		} else if ici && strings.HasPrefix(t, "- ") {
			l = append(l, strings.TrimSpace(t[2:]))
		}
	}
	if l == nil {
		err = fmt.Errorf("ajoute une section « ## %s » avec des lignes « - … » dans NOUVEAUTES.md", v)
	}
	return
}

var reFichier = regexp.MustCompile(`^(index\.html|[a-z]+\.js|LICENSE-three\.txt|polices/.+)$`)

func empaqueter(d string) ([]byte, error) {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	err := filepath.WalkDir(d, func(c string, e os.DirEntry, err error) error {
		if err != nil || e.IsDir() {
			return err
		}
		r, _ := filepath.Rel(d, c)
		n := filepath.ToSlash(r)
		if !reFichier.MatchString(n) || n == "serveur.js" {
			return nil
		}
		o, err := os.ReadFile(c)
		if err != nil {
			return err
		}
		if n == "index.html" { // polices fournies avec le jeu : aucun appel à l'extérieur
			t := strings.Replace(string(o), liens, `<style>@font-face{font-family:'VT323';src:url(polices/vt323.woff2) format('woff2')}@font-face{font-family:'Jacquard 24';src:url(polices/jacquard24.woff2) format('woff2')}</style>`, 1)
			if strings.Contains(t, "googleapis") {
				return errors.New("jeu/index.html charge encore des polices en ligne")
			}
			o = []byte(t)
		}
		w, err := z.CreateHeader(&zip.FileHeader{Name: n, Method: zip.Deflate}) // sans date : même jeu, même empreinte
		if err == nil {
			_, err = w.Write(o)
		}
		return err
	})
	err = errors.Join(err, z.Close())
	return b.Bytes(), err
}
