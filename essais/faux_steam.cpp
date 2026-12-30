// Faux Steam pour les tests : mêmes signatures que les en-têtes officiels, plusieurs clients reliés par une mémoire partagée.
// FAUX_ID / FAUX_NOM choisissent le joueur. Tous les joueurs sont amis.
#define STEAM_API_EXPORTS
#include <windows.h>
#include <cstdio>
#include <cstring>
#include <deque>
#include <vector>
#include <map>
#include <string>
#include "steam/steam_api_flat.h"
struct KV { char k[24], v[64]; };
struct Salon { uint64 id; int type; uint64 m[8]; KV d[10]; };
struct Msg { uint64 de, vers; int n; unsigned char b[4100]; };
struct Partage { uint64 id[8]; char nom[8][32]; Salon s[8]; uint32 suivant; Msg q[256]; uint32 ecrit; uint64 invite[8]; };
static Partage *P; static HANDLE M; static uint64 moi; static uint32 lu; static std::map<uint64, bool> accepte, demande; static std::vector<uint64> liste; static uint64 vuInv;
struct Cb { int num; std::vector<unsigned char> d; }; static std::deque<Cb> file; static std::map<uint64, Cb> res; static uint64 hs = 1; static Cb cour;
struct V { V() { WaitForSingleObject(M, INFINITE); } ~V() { ReleaseMutex(M); } };
template <class T> static void cb(const T &t) { Cb c; c.num = T::k_iCallback; c.d.assign((unsigned char *)&t, (unsigned char *)&t + sizeof t); file.push_back(c); }
template <class T> static uint64 rendre(const T &t) { uint64 h = ++hs; Cb c; c.num = T::k_iCallback; c.d.assign((unsigned char *)&t, (unsigned char *)&t + sizeof t); res[h] = c; SteamAPICallCompleted_t f{}; f.m_hAsyncCall = h; f.m_iCallback = c.num; f.m_cubParam = sizeof t; cb(f); return h; }
static Salon *salon(uint64 id) { for (auto &s : P->s) if (s.id && s.id == id) return &s; return 0; }
static int rang(uint64 id) { for (int i = 0; i < 8; i++) if (P->id[i] == id) return i; return -1; }
static bool dedans(Salon *s, uint64 id) { for (auto m : s->m) if (m == id) return true; return false; }
static void *X = (void *)0x1234;
extern "C" {
#define A __declspec(dllexport)
A ESteamAPIInitResult SteamAPI_InitFlat(SteamErrMsg *e) { char b[64]; if (!GetEnvironmentVariableA("FAUX_ID", b, 64)) { strcpy(*e, "pas de Steam"); return k_ESteamAPIInitResult_NoSteamClient; } if (GetEnvironmentVariableA("SteamAppId", b, 64) != 3 || strcmp(b, "480")) return k_ESteamAPIInitResult_FailedGeneric; GetEnvironmentVariableA("FAUX_ID", b, 64);
  M = CreateMutexA(0, 0, "harm_faux_m"); HANDLE h = CreateFileMappingA(INVALID_HANDLE_VALUE, 0, PAGE_READWRITE, 0, sizeof(Partage), "harm_faux_p"); P = (Partage *)MapViewOfFile(h, FILE_MAP_ALL_ACCESS, 0, 0, 0); V v; int n = atoi(b); moi = 76561197960265728ull + n; P->id[n] = moi; GetEnvironmentVariableA("FAUX_NOM", P->nom[n], 32); lu = P->ecrit; return k_ESteamAPIInitResult_OK; }
A void SteamAPI_Shutdown() { V v; P->id[rang(moi)] = 0; }
A HSteamPipe SteamAPI_GetHSteamPipe() { return 7; }
A void SteamAPI_ManualDispatch_Init() {}
A void SteamAPI_ManualDispatch_RunFrame(HSteamPipe) { V v; uint64 i = P->invite[rang(moi)]; if (i && i != vuInv) { vuInv = i; GameLobbyJoinRequested_t t{}; t.m_steamIDLobby = CSteamID(i); cb(t); }
  for (uint32 k = lu; k != P->ecrit; k++) { Msg &m = P->q[k % 256]; if (m.vers == moi && !accepte[m.de] && !demande[m.de]) { demande[m.de] = true; SteamNetworkingMessagesSessionRequest_t t{}; t.m_identityRemote.m_eType = k_ESteamNetworkingIdentityType_SteamID; t.m_identityRemote.m_cbSize = 8; t.m_identityRemote.m_steamID64 = m.de; cb(t); } } }
A bool SteamAPI_ManualDispatch_GetNextCallback(HSteamPipe p, CallbackMsg_t *c) { if (p != 7 || file.empty()) return false; cour = file.front(); file.pop_front(); c->m_hSteamUser = 1; c->m_iCallback = cour.num; c->m_pubParam = cour.d.data(); c->m_cubParam = cour.d.size(); return true; }
A void SteamAPI_ManualDispatch_FreeLastCallback(HSteamPipe) { memset(cour.d.data(), 0xEE, cour.d.size()); }
A bool SteamAPI_ManualDispatch_GetAPICallResult(HSteamPipe, SteamAPICall_t h, void *o, int n, int num, bool *f) { if (!res.count(h) || res[h].num != num || (int)res[h].d.size() != n) return false; memcpy(o, res[h].d.data(), n); *f = false; return true; }
A ISteamUser *SteamAPI_SteamUser_v023() { return (ISteamUser *)X; }
A ISteamFriends *SteamAPI_SteamFriends_v018() { return (ISteamFriends *)X; }
A ISteamMatchmaking *SteamAPI_SteamMatchmaking_v009() { return (ISteamMatchmaking *)X; }
A ISteamUtils *SteamAPI_SteamUtils_v010() { return (ISteamUtils *)X; }
A ISteamNetworkingMessages *SteamAPI_SteamNetworkingMessages_SteamAPI_v002() { return (ISteamNetworkingMessages *)X; }
A ISteamNetworkingUtils *SteamAPI_SteamNetworkingUtils_SteamAPI_v004() { return (ISteamNetworkingUtils *)X; }
A void SteamAPI_ISteamNetworkingUtils_InitRelayNetworkAccess(ISteamNetworkingUtils *) {}
A uint64_steamid SteamAPI_ISteamUser_GetSteamID(ISteamUser *) { return moi; }
A const char *SteamAPI_ISteamFriends_GetFriendPersonaName(ISteamFriends *, uint64_steamid i) { int r = rang(i); return r < 0 ? "[unknown]" : P->nom[r]; }
A const char *SteamAPI_ISteamFriends_GetPersonaName(ISteamFriends *) { return P->nom[rang(moi)]; }
A int SteamAPI_ISteamFriends_GetFriendCount(ISteamFriends *, int f) { int n = 0; for (auto i : P->id) if (i && i != moi) n++; return f == k_EFriendFlagImmediate ? n : 0; }
A uint64_steamid SteamAPI_ISteamFriends_GetFriendByIndex(ISteamFriends *, int k, int) { for (auto i : P->id) if (i && i != moi && !k--) return i; return 0; }
A EPersonaState SteamAPI_ISteamFriends_GetFriendPersonaState(ISteamFriends *, uint64_steamid) { return k_EPersonaStateOnline; }
A bool SteamAPI_ISteamFriends_GetFriendGamePlayed(ISteamFriends *, uint64_steamid i, FriendGameInfo_t *g) { V v; memset((void *)g, 0, sizeof *g); g->m_gameID = CGameID((uint32)480); for (auto &s : P->s) if (s.id && s.type != k_ELobbyTypeInvisible && dedans(&s, i)) g->m_steamIDLobby = CSteamID(s.id); return true; }
A bool SteamAPI_ISteamMatchmaking_RequestLobbyData(ISteamMatchmaking *, uint64_steamid) { return true; }
A SteamAPICall_t SteamAPI_ISteamMatchmaking_CreateLobby(ISteamMatchmaking *, ELobbyType t, int) { V v; for (auto &s : P->s) if (!s.id) { memset(&s, 0, sizeof s); s.id = (0x01860000ull << 32) | (0xABC00001u + 977 * P->suivant++); s.type = t; s.m[0] = moi; LobbyCreated_t c{}; c.m_eResult = k_EResultOK; c.m_ulSteamIDLobby = s.id; return rendre(c); } return 0; }
A SteamAPICall_t SteamAPI_ISteamMatchmaking_JoinLobby(ISteamMatchmaking *, uint64_steamid i) { V v; LobbyEnter_t e{}; e.m_ulSteamIDLobby = i; e.m_EChatRoomEnterResponse = k_EChatRoomEnterResponseDoesntExist; if (Salon *s = salon(i)) { e.m_EChatRoomEnterResponse = k_EChatRoomEnterResponseFull; for (auto &m : s->m) if (!m) { m = moi; e.m_EChatRoomEnterResponse = k_EChatRoomEnterResponseSuccess; break; } } return rendre(e); }
A void SteamAPI_ISteamMatchmaking_LeaveLobby(ISteamMatchmaking *, uint64_steamid i) { V v; if (Salon *s = salon(i)) { int n = 0; for (auto &m : s->m) { if (m == moi) m = 0; n += !!m; } if (!n) s->id = 0; } }
A int SteamAPI_ISteamMatchmaking_GetNumLobbyMembers(ISteamMatchmaking *, uint64_steamid i) { V v; int n = 0; if (Salon *s = salon(i)) for (auto m : s->m) n += !!m; return n; }
A uint64_steamid SteamAPI_ISteamMatchmaking_GetLobbyMemberByIndex(ISteamMatchmaking *, uint64_steamid i, int k) { V v; if (Salon *s = salon(i)) for (auto m : s->m) if (m && !k--) return m; return 0; }
A const char *SteamAPI_ISteamMatchmaking_GetLobbyData(ISteamMatchmaking *, uint64_steamid i, const char *k) { V v; static char o[64]; o[0] = 0; if (Salon *s = salon(i)) for (auto &d : s->d) if (!strcmp(d.k, k)) strcpy(o, d.v); return o; }
A bool SteamAPI_ISteamMatchmaking_SetLobbyData(ISteamMatchmaking *, uint64_steamid i, const char *k, const char *w) { V v; Salon *s = salon(i); if (!s || !dedans(s, moi)) return false; for (auto &d : s->d) if (!d.k[0] || !strcmp(d.k, k)) { strncpy(d.k, k, 23); strncpy(d.v, w, 63); return true; } return false; }
static std::vector<std::pair<std::string, std::string>> filtre;
A void SteamAPI_ISteamMatchmaking_AddRequestLobbyListStringFilter(ISteamMatchmaking *, const char *k, const char *w, ELobbyComparison) { filtre.push_back({k, w}); }
A void SteamAPI_ISteamMatchmaking_AddRequestLobbyListDistanceFilter(ISteamMatchmaking *, ELobbyDistanceFilter) {}
A void SteamAPI_ISteamMatchmaking_AddRequestLobbyListResultCountFilter(ISteamMatchmaking *, int) {}
A SteamAPICall_t SteamAPI_ISteamMatchmaking_RequestLobbyList(ISteamMatchmaking *) { liste.clear(); { V v; for (auto &s : P->s) if (s.id && s.type >= k_ELobbyTypePublic) { bool ok = true; for (auto &f : filtre) { bool t = false; for (auto &d : s.d) t |= f.first == d.k && f.second == d.v; ok &= t; } if (ok) liste.push_back(s.id); } } filtre.clear(); LobbyMatchList_t l{}; l.m_nLobbiesMatching = liste.size(); return rendre(l); }
A uint64_steamid SteamAPI_ISteamMatchmaking_GetLobbyByIndex(ISteamMatchmaking *, int i) { return i < (int)liste.size() ? liste[i] : 0; }
A bool SteamAPI_ISteamMatchmaking_InviteUserToLobby(ISteamMatchmaking *, uint64_steamid l, uint64_steamid i) { V v; int r = rang(i); if (r < 0) return false; P->invite[r] = l; return true; }
A EResult SteamAPI_ISteamNetworkingMessages_SendMessageToUser(ISteamNetworkingMessages *, const SteamNetworkingIdentity &i, const void *b, uint32 n, int, int canal) { V v; if (canal != 7 || i.m_eType != k_ESteamNetworkingIdentityType_SteamID || n > 4096) return k_EResultInvalidParam; accepte[i.m_steamID64] = true; Msg &m = P->q[P->ecrit % 256]; m.de = moi; m.vers = i.m_steamID64; m.n = n; memcpy(m.b, b, n); P->ecrit++; return k_EResultOK; }
A int SteamAPI_ISteamNetworkingMessages_ReceiveMessagesOnChannel(ISteamNetworkingMessages *, int canal, SteamNetworkingMessage_t **o, int max) { V v; int n = 0; if (P->ecrit - lu > 250) lu = P->ecrit - 250; while (canal == 7 && lu != P->ecrit && n < max) { Msg &m = P->q[lu % 256]; if (m.vers == moi && !accepte[m.de]) break; /* comme Steam : gardé jusqu'à l'acceptation */ lu++; if (m.vers != moi || !accepte[m.de]) continue; auto *r = (SteamNetworkingMessage_t *)calloc(1, 512); r->m_pData = malloc(m.n); memcpy(r->m_pData, m.b, m.n); r->m_cbSize = m.n; r->m_identityPeer.m_eType = k_ESteamNetworkingIdentityType_SteamID; r->m_identityPeer.m_cbSize = 8; r->m_identityPeer.m_steamID64 = m.de; o[n++] = r; } return n; }
A void SteamAPI_SteamNetworkingMessage_t_Release(SteamNetworkingMessage_t *m) { free(m->m_pData); free(m); }
A bool SteamAPI_ISteamNetworkingMessages_AcceptSessionWithUser(ISteamNetworkingMessages *, const SteamNetworkingIdentity &i) { accepte[i.m_steamID64] = true; return true; }
A bool SteamAPI_ISteamNetworkingMessages_CloseSessionWithUser(ISteamNetworkingMessages *, const SteamNetworkingIdentity &i) { accepte.erase(i.m_steamID64); demande.erase(i.m_steamID64); return true; }
}
