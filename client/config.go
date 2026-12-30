//go:build windows

package main

import (
	"crypto/ed25519"
	"embed"
	"encoding/base64"
	"strings"

	"harm/interne/maj"
)

// Où chercher les mises à jour. Le dépôt doit être public ; la signature protège le contenu.
const sourceMaj = "https://github.com/Yurogin/HARM/releases/latest/download/maj.json"

//go:embed VERSION
var texteVersion string

//go:embed cle.pub
var texteCle string

//go:embed jeu.pak
var jeuDorigine []byte

//go:embed jeu.version
var versionDorigine string

//go:embed steam/steam_api64.dll
var dllSteam []byte

//go:embed lanceur
var lanceur embed.FS

func versionClient() string { return strings.TrimSpace(texteVersion) }

func clePublique() ed25519.PublicKey {
	b, err := base64.StdEncoding.DecodeString(strings.TrimSpace(texteCle))
	if err != nil || len(b) != ed25519.PublicKeySize {
		return nil
	}
	return b
}

func paquetDorigine() (maj.Paquet, string) {
	p, err := maj.LirePaquet(jeuDorigine)
	if err != nil {
		panic(err)
	}
	return p, strings.TrimSpace(versionDorigine)
}
