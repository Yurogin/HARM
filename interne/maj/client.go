package maj

import (
	"context"
	"crypto/ed25519"
	"crypto/tls"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"time"
)

// Client cherche, vérifie et range les mises à jour.
type Client struct {
	Source  string // adresse de maj.json, en https
	Cle     ed25519.PublicKey
	Dossier string
	HTTP    *http.Client // nil : client strict par défaut
}

func (c *Client) http() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{
		Timeout:   3 * time.Minute,
		Transport: &http.Transport{Proxy: http.ProxyFromEnvironment, TLSClientConfig: &tls.Config{MinVersion: tls.VersionTLS12}, TLSHandshakeTimeout: 8 * time.Second, ResponseHeaderTimeout: 15 * time.Second},
		CheckRedirect: func(r *http.Request, via []*http.Request) error {
			if r.URL.Scheme != "https" || len(via) > 6 {
				return errors.New("redirection refusée")
			}
			return nil
		},
	}
}

func (c *Client) lire(ctx context.Context, adresse string, max int64) ([]byte, error) {
	r, err := http.NewRequestWithContext(ctx, "GET", adresse, nil)
	if err != nil {
		return nil, err
	}
	if r.URL.Scheme != "https" {
		return nil, errors.New("source de mise à jour sans https")
	}
	r.Header.Set("User-Agent", "HARM")
	p, err := c.http().Do(r)
	if err != nil {
		return nil, err
	}
	defer p.Body.Close()
	if p.StatusCode != 200 {
		return nil, fmt.Errorf("réponse %d", p.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(p.Body, max+1))
	if err == nil && int64(len(b)) > max {
		err = errors.New("fichier plus gros que prévu")
	}
	return b, err
}

// Chercher renvoie le dernier manifeste signé.
func (c *Client) Chercher(ctx context.Context) (Manifeste, []byte, error) {
	b, err := c.lire(ctx, c.Source, MaxManifeste)
	if err != nil {
		return Manifeste{}, nil, err
	}
	m, err := Ouvrir(b, c.Cle)
	return m, b, err
}

// Telecharger prend un fichier du manifeste, à côté de maj.json, et vérifie son empreinte.
func (c *Client) Telecharger(ctx context.Context, f Fichier) ([]byte, error) {
	u, err := url.Parse(c.Source)
	if err != nil {
		return nil, err
	}
	b, err := c.lire(ctx, u.ResolveReference(&url.URL{Path: f.Nom}).String(), f.Taille)
	if err != nil {
		return nil, err
	}
	return b, f.Verifier(b)
}

// Installe relit le jeu téléchargé et le revérifie entièrement ; false s'il manque ou a été modifié.
func (c *Client) Installe() (Manifeste, Paquet, bool) {
	b, err := os.ReadFile(filepath.Join(c.Dossier, "maj.json"))
	if err != nil {
		return Manifeste{}, nil, false
	}
	m, err := Ouvrir(b, c.Cle)
	if err != nil {
		return m, nil, false
	}
	j, err := os.ReadFile(filepath.Join(c.Dossier, "jeu.pak"))
	if err != nil || m.Jeu.Verifier(j) != nil {
		return m, nil, false
	}
	p, err := LirePaquet(j)
	return m, p, err == nil
}

// Installer écrit le jeu puis son manifeste ; une coupure entre les deux est détectée par Installe.
func (c *Client) Installer(brut, jeu []byte) error {
	if err := os.MkdirAll(c.Dossier, 0o700); err != nil {
		return err
	}
	if err := Ecrire(filepath.Join(c.Dossier, "jeu.pak"), jeu); err != nil {
		return err
	}
	return Ecrire(filepath.Join(c.Dossier, "maj.json"), brut)
}

// Ecrire remplace un fichier d'un seul coup.
func Ecrire(chemin string, b []byte) error {
	t := chemin + ".tmp"
	if err := os.WriteFile(t, b, 0o600); err != nil {
		return err
	}
	return os.Rename(t, chemin)
}

// RemplacerExe pose le nouveau client à la place de l'actuel (Windows autorise à renommer un exe lancé).
func RemplacerExe(exe string, b []byte) error {
	neuf, vieux := exe+".neuf", exe+".vieux"
	if err := os.WriteFile(neuf, b, 0o755); err != nil {
		return err
	}
	os.Remove(vieux)
	if err := os.Rename(exe, vieux); err != nil {
		os.Remove(neuf)
		return err
	}
	if err := os.Rename(neuf, exe); err != nil {
		return errors.Join(err, os.Rename(vieux, exe))
	}
	return nil
}
