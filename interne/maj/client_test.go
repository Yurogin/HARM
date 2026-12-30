package maj

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/ed25519"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func pak() []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	w, _ := z.Create("index.html")
	w.Write([]byte("salut"))
	z.Close()
	return b.Bytes()
}
func TestParcours(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(nil)
	jeu, exe := pak(), []byte("nouvel exe")
	m := Manifeste{Format: 1, Version: "1.1.0", VersionClient: "1.0.1", Jeu: Empreinte("jeu.pak", jeu), Client: Empreinte("HARM.exe", exe)}
	brut, _ := Signer(m, priv)
	sert := map[string][]byte{"/v/maj.json": brut, "/v/jeu.pak": jeu, "/v/HARM.exe": exe}
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if b := sert[r.URL.Path]; b != nil {
			w.Write(b)
		} else {
			w.WriteHeader(404)
		}
	}))
	defer s.Close()
	d := t.TempDir()
	c := &Client{Source: s.URL + "/v/maj.json", Cle: pub, Dossier: filepath.Join(d, "R"), HTTP: s.Client()}
	if _, _, ok := c.Installe(); ok {
		t.Fatal("rien n'est installé")
	}
	g, b, err := c.Chercher(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	j, err := c.Telecharger(context.Background(), g.Jeu)
	if err != nil {
		t.Fatal(err)
	}
	if err = c.Installer(b, j); err != nil {
		t.Fatal(err)
	}
	if v, p, ok := c.Installe(); !ok || v.Version != "1.1.0" || string(p["index.html"]) != "salut" {
		t.Fatal("installation")
	}
	// jeu modifié sur le disque
	os.WriteFile(filepath.Join(c.Dossier, "jeu.pak"), append(jeu, 0), 0o600)
	if _, _, ok := c.Installe(); ok {
		t.Fatal("jeu trafiqué accepté")
	}
	// hébergement piraté : même taille, autre contenu ; puis fichier trop gros
	x := bytes.Clone(jeu)
	x[len(x)/2] ^= 1
	for _, k := range [][]byte{x, append(bytes.Clone(jeu), jeu...)} {
		sert["/v/jeu.pak"] = k
		if _, err := c.Telecharger(context.Background(), g.Jeu); err == nil {
			t.Fatal("fichier trafiqué accepté")
		}
	}
	// http simple refusé
	h := &Client{Source: "http://exemple.test/maj.json", Cle: pub}
	if _, _, err := h.Chercher(context.Background()); err == nil {
		t.Fatal("http accepté")
	}
	e := filepath.Join(d, "R.exe")
	os.WriteFile(e, []byte("ancien"), 0o755)
	if err := RemplacerExe(e, exe); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(e); string(b) != "nouvel exe" {
		t.Fatal("exe non remplacé")
	}
}
