import { useCallback, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { GameType, Language, PlayerProfile } from './types/game';
import { getDefaultProfile, initStorageAndProfile, saveProfile } from './utils/storage';
import { soundFX } from './utils/sound';
import { t } from './i18n/translations';
import { useRoomSession } from './hooks/useRoomSession';
import { TopBar } from './components/TopBar';
import { LobbyView } from './components/LobbyView';
import { UnoTable } from './components/UnoTable';
import { MafiaTable } from './components/MafiaTable';
import { ProfileModal } from './components/ProfileModal';
import { RulesModal } from './components/RulesModal';
import { RoomMusicBar } from './components/RoomMusicBar';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(getDefaultProfile);
  const [showProfile, setShowProfile] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showMusic, setShowMusic] = useState(false);

  useEffect(() => {
    initStorageAndProfile().then((loaded) => {
      setProfile(loaded);
      soundFX.setMuted(loaded.muted);
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<PlayerProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      soundFX.setMuted(next.muted);
      saveProfile(next);
      return next;
    });
  }, []);

  const handleGameComplete = useCallback((game: GameType, won: boolean) => {
    setProfile((prev) => {
      const next: PlayerProfile = {
        ...prev,
        gamesPlayed: prev.gamesPlayed + 1,
        unoWins: game === 'uno' && won ? prev.unoWins + 1 : prev.unoWins,
        mafiaWins: game === 'mafia' && won ? prev.mafiaWins + 1 : prev.mafiaWins,
      };
      saveProfile(next);
      return next;
    });
  }, []);

  const session = useRoomSession(profile, handleGameComplete);

  const handleToggleSound = () => {
    updateProfile({ muted: !profile.muted });
  };

  const handleChangeLang = (lang: Language) => {
    soundFX.playClick();
    updateProfile({ lang });
  };

  const inPlayingUno = session.room?.lobbyPhase === 'PLAYING' && session.room.gameType === 'uno' && session.unoState;
  const inPlayingMafia = session.room?.lobbyPhase === 'PLAYING' && session.room.gameType === 'mafia' && session.mafiaState;

  return (
    <div
      className={`w-full flex flex-col bg-[#080C10] text-slate-100 overflow-x-hidden ${
        inPlayingUno || inPlayingMafia ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      }`}
    >
      <TopBar
        profile={profile}
        inRoom={Boolean(session.room)}
        roomCode={session.room?.roomCode}
        showMusicButton={Boolean(session.room && (session.isHost || session.room.music))}
        musicPlaying={Boolean(session.room?.music?.isPlaying)}
        musicNeedsUnlock={session.musicControls.needsUnlock}
        onToggleSound={handleToggleSound}
        onChangeLang={handleChangeLang}
        onOpenProfile={() => setShowProfile(true)}
        onOpenRules={() => setShowRules(true)}
        onOpenMusic={() => setShowMusic(true)}
        onLeaveRoom={() => {
          setShowMusic(false);
          session.leaveRoom();
        }}
      />

      {(inPlayingUno || inPlayingMafia) && session.connectionStatus === 'error' ? (
        <div className="bg-rose-950/90 border-b border-rose-500/40 px-4 py-2 flex items-center justify-between gap-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="text-rose-400 shrink-0" />
            <span>
              {session.errorCode === 'DISCONNECTED'
                ? t(profile.lang, 'disconnectedFromHost')
                : t(profile.lang, 'hostError')}
            </span>
          </div>
          <button
            onClick={session.leaveRoom}
            className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold whitespace-nowrap cursor-pointer"
          >
            {t(profile.lang, 'leaveRoom')}
          </button>
        </div>
      ) : null}

      {inPlayingUno ? (
        <UnoTable
          lang={profile.lang}
          myPlayerId={profile.playerId}
          isHost={session.isHost}
          state={session.unoState!}
          clockOffset={session.clockOffset}
          onPlayCard={session.playCard}
          onDrawCard={session.drawCard}
          onPressUno={session.pressUno}
          onPressCatch={session.pressCatch}
          onSpectate={session.spectateGame}
          onPlayAgain={session.startGame}
          onReturnLobby={session.returnToLobby}
        />
      ) : inPlayingMafia ? (
        <MafiaTable
          lang={profile.lang}
          myPlayerId={profile.playerId}
          isHost={session.isHost}
          state={session.mafiaState!}
          clockOffset={session.clockOffset}
          onAckRole={session.ackMafiaRole}
          onNightTarget={session.submitNightTarget}
          onSendChat={session.sendMafiaChat}
          onQuickAccusation={session.sendQuickAccusation}
          onSkipDay={session.skipMafiaDay}
          onVote={session.castMafiaVote}
          onSpectate={session.spectateGame}
          onPlayAgain={session.startGame}
          onReturnLobby={session.returnToLobby}
        />
      ) : (
        <LobbyView
          lang={profile.lang}
          myPlayerId={profile.playerId}
          room={session.room}
          isHost={session.isHost}
          connectionStatus={session.connectionStatus}
          errorCode={session.errorCode}
          musicControls={session.musicControls}
          onCreateRoom={session.createRoom}
          onJoinRoom={session.joinRoom}
          onAddBot={session.addBot}
          onRemoveBot={session.removeBot}
          onSwitchGameType={session.switchGameType}
          onSetMafiaTimer={session.setMafiaTimer}
          onStartGame={session.startGame}
        />
      )}

      {showProfile ? (
        <ProfileModal
          profile={profile}
          onSave={updateProfile}
          onClose={() => setShowProfile(false)}
        />
      ) : null}

      {showRules ? (
        <RulesModal lang={profile.lang} onClose={() => setShowRules(false)} />
      ) : null}

      {showMusic && session.room ? (
        <RoomMusicBar
          lang={profile.lang}
          isHost={session.isHost}
          music={session.musicControls}
          variant="modal"
          onClose={() => setShowMusic(false)}
        />
      ) : null}
    </div>
  );
}
