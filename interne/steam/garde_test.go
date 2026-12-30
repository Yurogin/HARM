package steam

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

func TestCode(t *testing.T) {
	for _, bas := range []uint64{0, 1, 0xdeadbeef, 0xffffffff} {
		s := NouveauSecret()
		c, err := EcrireCode(hautSalon|bas, s)
		if err != nil || len(c) != 19 {
			t.Fatal(c, err)
		}
		a, b, err := LireCode(" " + strings.ToLower(c) + " ")
		if err != nil || a != hautSalon|bas || !bytes.Equal(b, s) {
			t.Fatal(c, a, b, err)
		}
	}
	for _, c := range []string{"", "ABCD", "!!!!-!!!!-!!!!-!!!!", strings.Repeat("A", 17)} {
		if _, _, err := LireCode(c); err == nil {
			t.Fatal(c)
		}
	}
}
func TestPreuve(t *testing.T) {
	s := NouveauSecret()
	p := Preuve(s, 1, 2, 3)
	if !PreuveValide(p, s, 1, 2, 3) || PreuveValide(p, s, 1, 4, 3) || PreuveValide(p, s, 1, 3, 2) || PreuveValide(p, s, 9, 2, 3) || PreuveValide(p, NouveauSecret(), 1, 2, 3) || PreuveValide(nil, s, 1, 2, 3) {
		t.Fatal("preuve")
	}
}
func TestSeau(t *testing.T) {
	var s Seau
	t0, n := time.Now(), 0
	for i := 0; i < 1000; i++ {
		if s.Prendre(t0.Add(time.Duration(i)*time.Millisecond), 60, 90) {
			n++
		}
	}
	if n < 145 || n > 152 {
		t.Fatal(n)
	}
}
