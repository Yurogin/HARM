//go:build windows && !essai

package main

import (
	"unsafe"

	"golang.org/x/sys/windows"

	"harm/interne/maj"
)

// Réglages réservés aux tests automatiques (voir essai.go) ; ici, rien n'est modifiable de l'extérieur.
func reglages(*maj.Client) (navigateur string, options []string, dll string) { return "", nil, "" }

// seul : une seule fenêtre à la fois. Relancer HARM ramène celle qui est déjà ouverte.
func seul() bool {
	_, err := windows.CreateMutex(nil, false, u16("HARM-client")) // gardé jusqu'à la fin du programme
	if err != windows.ERROR_ALREADY_EXISTS {
		return true
	}
	if h, _, _ := user32.NewProc("FindWindowW").Call(uintptr(unsafe.Pointer(u16(classeFenetre))), 0); h != 0 {
		if r, _, _ := user32.NewProc("IsIconic").Call(h); r != 0 {
			user32.NewProc("ShowWindow").Call(h, 9)
		}
		user32.NewProc("SetForegroundWindow").Call(h)
	}
	return false
}
