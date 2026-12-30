// cles : crée la paire de clés qui signe les mises à jour. À lancer une seule fois.
package main

import (
	"crypto/ed25519"
	"encoding/base64"
	"fmt"
	"os"
)

func main() {
	if _, err := os.Stat("cle-privee.txt"); err == nil {
		fmt.Println("cle-privee.txt existe déjà. La remplacer couperait les mises à jour des clients déjà installés.")
		os.Exit(1)
	}
	pub, priv, err := ed25519.GenerateKey(nil)
	if err == nil {
		err = os.WriteFile("cle-privee.txt", []byte(base64.StdEncoding.EncodeToString(priv.Seed())+"\n"), 0o600)
	}
	if err == nil {
		err = os.WriteFile("client/cle.pub", []byte(base64.StdEncoding.EncodeToString(pub)+"\n"), 0o644)
	}
	if err != nil {
		fmt.Println(err)
		os.Exit(1)
	}
	fmt.Println("Clés créées. Garde cle-privee.txt pour toi : elle permet de signer des mises à jour.")
}
