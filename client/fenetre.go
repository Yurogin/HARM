//go:build windows

package main

import (
	"sync"
	"unsafe"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"golang.org/x/sys/windows"
)

var (
	user32, gdi32, dwm = windows.NewLazySystemDLL("user32.dll"), windows.NewLazySystemDLL("gdi32.dll"), windows.NewLazySystemDLL("dwmapi.dll")
	pDef               = user32.NewProc("DefWindowProcW")
	pPost              = user32.NewProc("PostMessageW")
	pPlace             = user32.NewProc("SetWindowPos")
	pGetLong, pSetLong = user32.NewProc("GetWindowLongPtrW"), user32.NewProc("SetWindowLongPtrW")
	pGetPl, pSetPl     = user32.NewProc("GetWindowPlacement"), user32.NewProc("SetWindowPlacement")
)

const (
	wmTaches    = 0x8001
	styleNormal = 0x00CF0000 // WS_OVERLAPPEDWINDOW
	gwlStyle    = ^uintptr(15)
)

const classeFenetre = "HARM"

type classe struct {
	taille, style                  uint32
	proc                           uintptr
	extraC, extraF                 int32
	instance, icone, curseur, fond windows.Handle
	menu, nom                      *uint16
	petite                         windows.Handle
}
type point struct{ x, y int32 }
type rect struct{ g, h, d, b int32 }
type message struct {
	fen    uintptr
	num    uint32
	w, l   uintptr
	temps  uint32
	souris point
	_      uint32
}
type placement struct {
	taille, options, montre uint32
	min, max                point
	normal                  rect
}

type fenetre struct {
	h       uintptr
	web     *edge.Chromium
	pret    bool
	pleine  bool
	avant   placement
	verrou  sync.Mutex
	taches  []func()
	fermer  func()
	message func(string)
}

// surFil exécute f dans le fil de la fenêtre, le seul autorisé à parler à WebView2.
func (f *fenetre) surFil(t func()) {
	f.verrou.Lock()
	f.taches = append(f.taches, t)
	f.verrou.Unlock()
	pPost.Call(f.h, wmTaches, 0, 0)
}

func u16(s string) *uint16 { p, _ := windows.UTF16PtrFromString(s); return p }

func ouvrirFenetre(titre string) *fenetre {
	f := &fenetre{}
	user32.NewProc("SetProcessDpiAwarenessContext").Call(^uintptr(3)) // PER_MONITOR_AWARE_V2
	var inst windows.Handle
	windows.GetModuleHandleEx(0, nil, &inst)
	charger := func(n uintptr, id uintptr) windows.Handle {
		r, _, _ := user32.NewProc("LoadImageW").Call(n, id, 1, 0, 0, 0x8040)
		return windows.Handle(r)
	}
	cur, _, _ := user32.NewProc("LoadCursorW").Call(0, 32512)
	fond, _, _ := gdi32.NewProc("CreateSolidBrush").Call(0x1c0c14) // #140c1c
	ic := charger(uintptr(inst), 1)
	c := classe{style: 3, proc: windows.NewCallback(f.proc), instance: inst, icone: ic, petite: ic, curseur: windows.Handle(cur), fond: windows.Handle(fond), nom: u16(classeFenetre)}
	c.taille = uint32(unsafe.Sizeof(c))
	user32.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&c)))
	l, _, _ := user32.NewProc("GetSystemMetrics").Call(0)
	h, _, _ := user32.NewProc("GetSystemMetrics").Call(1)
	L, H := min(int(l)*4/5, 1920), min(int(h)*4/5, 1080)
	f.h, _, _ = user32.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(c.nom)), uintptr(unsafe.Pointer(u16(titre))), styleNormal, uintptr((int(l)-L)/2), uintptr((int(h)-H)/2), uintptr(L), uintptr(H), 0, 0, uintptr(inst), 0)
	sombre := int32(1)
	if dwm.Load() == nil {
		dwm.NewProc("DwmSetWindowAttribute").Call(f.h, 20, uintptr(unsafe.Pointer(&sombre)), 4)
	}
	user32.NewProc("ShowWindow").Call(f.h, 1)
	user32.NewProc("UpdateWindow").Call(f.h)
	return f
}

func (f *fenetre) proc(h uintptr, m uint32, w, l uintptr) uintptr {
	switch m {
	case wmTaches:
		f.verrou.Lock()
		t := f.taches
		f.taches = nil
		f.verrou.Unlock()
		for _, t := range t {
			t()
		}
		return 0
	case 0x0005: // WM_SIZE
		if f.pret {
			f.web.Resize()
		}
	case 0x0003: // WM_MOVE
		if f.pret {
			f.web.NotifyParentWindowPositionChanged()
		}
	case 0x0007: // WM_SETFOCUS
		if f.pret {
			f.web.Focus()
			return 0
		}
	case 0x0024: // WM_GETMINMAXINFO
		(*[10]int32)(*(*unsafe.Pointer)(unsafe.Pointer(&l)))[6] = 860
		(*[10]int32)(*(*unsafe.Pointer)(unsafe.Pointer(&l)))[7] = 560
		return 0
	case 0x02E0: // WM_DPICHANGED
		r := (*rect)(*(*unsafe.Pointer)(unsafe.Pointer(&l)))
		pPlace.Call(h, 0, uintptr(r.g), uintptr(r.h), uintptr(r.d-r.g), uintptr(r.b-r.h), 0x14)
	case 0x0010: // WM_CLOSE
		if f.fermer != nil {
			f.fermer()
		}
		user32.NewProc("DestroyWindow").Call(h)
		return 0
	case 0x0002: // WM_DESTROY
		user32.NewProc("PostQuitMessage").Call(0)
		return 0
	}
	r, _, _ := pDef.Call(h, uintptr(m), w, l)
	return r
}

// basculer : plein écran sans bordure, sur l'écran où se trouve la fenêtre.
func (f *fenetre) basculer() {
	if f.pleine = !f.pleine; f.pleine {
		f.avant.taille = uint32(unsafe.Sizeof(f.avant))
		pGetPl.Call(f.h, uintptr(unsafe.Pointer(&f.avant)))
		var mi struct {
			taille        uint32
			tout, travail rect
			options       uint32
		}
		mi.taille = uint32(unsafe.Sizeof(mi))
		m, _, _ := user32.NewProc("MonitorFromWindow").Call(f.h, 2)
		user32.NewProc("GetMonitorInfoW").Call(m, uintptr(unsafe.Pointer(&mi)))
		pSetLong.Call(f.h, gwlStyle, 0x90000000) // WS_POPUP | WS_VISIBLE
		pPlace.Call(f.h, 0, uintptr(mi.tout.g), uintptr(mi.tout.h), uintptr(mi.tout.d-mi.tout.g), uintptr(mi.tout.b-mi.tout.h), 0x0220)
	} else {
		pSetLong.Call(f.h, gwlStyle, styleNormal|0x10000000)
		pSetPl.Call(f.h, uintptr(unsafe.Pointer(&f.avant)))
		pPlace.Call(f.h, 0, 0, 0, 0, 0, 0x0227)
	}
	f.web.Resize()
	f.web.Focus()
}

func (f *fenetre) boucle() {
	var m message
	lire := user32.NewProc("GetMessageW")
	trad, env := user32.NewProc("TranslateMessage"), user32.NewProc("DispatchMessageW")
	for {
		if r, _, _ := lire.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0); int32(r) <= 0 {
			return
		}
		trad.Call(uintptr(unsafe.Pointer(&m)))
		env.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func boite(texte string) {
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(u16(texte))), uintptr(unsafe.Pointer(u16("HARM"))), 0x30)
}
