package maj

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"strings"
	"testing"
)

func exemple(t *testing.T) (Manifeste, []byte, ed25519.PublicKey) {
	pub, priv, _ := ed25519.GenerateKey(nil)
	m := Manifeste{Format: 1, Version: "1.2.0", VersionClient: "1.0.0", Jeu: Empreinte("jeu.pak", []byte("a")), Client: Empreinte("HARM.exe", []byte("b"))}
	b, err := Signer(m, priv)
	if err != nil {
		t.Fatal(err)
	}
	return m, b, pub
}
func TestSignature(t *testing.T) {
	_, b, pub := exemple(t)
	if m, err := Ouvrir(b, pub); err != nil || m.Version != "1.2.0" {
		t.Fatal(m, err)
	}
	autre, _, _ := ed25519.GenerateKey(nil)
	if _, err := Ouvrir(b, autre); err == nil {
		t.Fatal("clé étrangère acceptée")
	}
	for i := 15; i < len(b)-4; i += 7 {
		c := bytes.Clone(b)
		if c[i] == 'A' {
			c[i] = 'B'
		} else {
			c[i] = 'A'
		}
		if _, err := Ouvrir(c, pub); err == nil && !bytes.Equal(c, b) {
			t.Fatalf("octet %d modifié et accepté", i)
		}
	}
}
func TestVersions(t *testing.T) {
	if !PlusRecent("1.10.0", "1.9.9") || PlusRecent("1.0.0", "1.0.0") || PlusRecent("1.0", "0.9.0") || PlusRecent("0.9.0", "1.0.0") {
		t.Fatal("ordre des versions")
	}
}
func TestEmpreinte(t *testing.T) {
	m, _, _ := exemple(t)
	if m.Jeu.Verifier([]byte("a")) != nil || m.Jeu.Verifier([]byte("c")) == nil {
		t.Fatal("empreinte")
	}
}
func TestPaquetPiege(t *testing.T) {
	for _, n := range []string{"../x.js", "/etc/x", `..\x`, "a/../../b", "C:x"} {
		var b bytes.Buffer
		z := zip.NewWriter(&b)
		w, _ := z.Create("index.html")
		w.Write([]byte("ok"))
		w, _ = z.Create(n)
		w.Write([]byte("x"))
		z.Close()
		if _, err := LirePaquet(b.Bytes()); err == nil || !strings.Contains(err.Error(), "refusé") {
			t.Fatal(n, "accepté")
		}
	}
}
