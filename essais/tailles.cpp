#include <cstdio>
#include <cstddef>
#include "steam/steam_api_flat.h"
#define O(s,f) printf(#s "." #f " %d\n",(int)offsetof(s,f))
#define Z(s) printf(#s " taille %d cb %d\n",(int)sizeof(s),(int)s::k_iCallback)
int main(){
printf("CallbackMsg_t %d\n",(int)sizeof(CallbackMsg_t));O(CallbackMsg_t,m_iCallback);O(CallbackMsg_t,m_pubParam);O(CallbackMsg_t,m_cubParam);
Z(LobbyCreated_t);O(LobbyCreated_t,m_ulSteamIDLobby);Z(LobbyEnter_t);O(LobbyEnter_t,m_EChatRoomEnterResponse);Z(LobbyMatchList_t);Z(LobbyChatUpdate_t);O(LobbyChatUpdate_t,m_ulSteamIDUserChanged);Z(LobbyKicked_t);Z(LobbyInvite_t);Z(LobbyDataUpdate_t);
Z(GameLobbyJoinRequested_t);O(GameLobbyJoinRequested_t,m_steamIDLobby);Z(SteamNetworkingMessagesSessionRequest_t);Z(SteamNetworkingMessagesSessionFailed_t);Z(SteamAPICallCompleted_t);O(SteamAPICallCompleted_t,m_iCallback);O(SteamAPICallCompleted_t,m_cubParam);Z(SteamServersDisconnected_t);
printf("Identity %d\n",(int)sizeof(SteamNetworkingIdentity));O(SteamNetworkingMessage_t,m_pData);O(SteamNetworkingMessage_t,m_cbSize);O(SteamNetworkingMessage_t,m_identityPeer);
printf("FriendGameInfo %d\n",(int)sizeof(FriendGameInfo_t));O(FriendGameInfo_t,m_gameID);O(FriendGameInfo_t,m_steamIDLobby);
printf("lobby private %d friends %d public %d; equal %d; worldwide %d; friendimm %d; persona offline %d; err %d\n",k_ELobbyTypePrivate,k_ELobbyTypeFriendsOnly,k_ELobbyTypePublic,k_ELobbyComparisonEqual,k_ELobbyDistanceFilterWorldwide,k_EFriendFlagImmediate,k_EPersonaStateOffline,(int)sizeof(SteamErrMsg));}
