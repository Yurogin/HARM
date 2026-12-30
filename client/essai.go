//go:build windows && essai

package main

import (
	"crypto/tls"
	"net/http"
	"os"
	"strings"

	"harm/interne/maj"
)

// Compilé seulement avec -tags essai : faux Steam, serveur de mise à jour local, WebView2 portable.
func reglages(c *maj.Client) (string, []string, string) {
	if s := os.Getenv("HARM_SOURCE"); s != "" {
		c.Source = s
		c.HTTP = &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}}
	}
	if d := os.Getenv("HARM_DOSSIER"); d != "" {
		c.Dossier = d
	}
	return os.Getenv("HARM_WEBVIEW"), strings.Fields(os.Getenv("HARM_OPTIONS")), os.Getenv("HARM_STEAM")
}

func seul() bool { return true } // les tests ouvrent plusieurs clients
