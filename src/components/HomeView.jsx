import React, { useMemo } from 'react';
import { BookOpen, ChartNoAxesColumn, ChevronRight, Compass, Puzzle, Search, Settings, Timer } from 'lucide-react';
import { MISSIONS } from '../data/campaignData';
import { MASTER_PLANS, OPENING_SYSTEMS } from '../data/phase3Data';
import { SPARRING_BOTS } from '../data/sparringData';
import { START_FEN, replayGame } from '../engine/game';
import { getQuestCards } from '../utils/storage';
import { MiniBoard } from './MiniBoard';

function ModeRow({ icon: Icon, title, detail, status, onClick }) {
  return (
    <button type="button" onClick={onClick} className="menu-row home-row">
      <Icon className="w-5 h-5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] font-medium text-[var(--text-primary)]">{title}</span>
        <span className="block text-[13px] text-[var(--text-secondary)]">{detail}</span>
      </span>
      {status && <span className="font-mono-num text-[13px] text-[var(--text-secondary)] shrink-0">{status}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
    </button>
  );
}

export function HomeView({ state, onOpen, onOpenSettings }) {
  const { game } = state;
  const inProgress = Boolean(game && !game.result && game.moves.length > 0);
  const rival = SPARRING_BOTS.find((b) => b.id === game?.botId);
  const chess = useMemo(() => (inProgress ? replayGame(game.moves) : null), [inProgress, game]);

  const solved = MISSIONS.filter((m) => state.starsByMission[m.id]).length;
  const nextMission = MISSIONS.find((m) => m.id === state.activeMissionId) || MISSIONS[0];
  const rewards = getQuestCards(state.quests).filter((q) => q.completed && !q.claimed).length;

  return (
    <div className="home">
      <header className="flex items-center justify-between h-12">
        <span className="text-[15px] font-semibold text-[var(--text-primary)]">Checkmate Protocol</span>
        <button type="button" onClick={onOpenSettings} aria-label="Settings" className="icon-button -mr-2.5">
          <Settings className="w-5 h-5" />
        </button>
      </header>

      <h1 className="home-title">Choose how to play</h1>

      <div className="home-grid">
        <section className="home-hero" aria-label="Play a game">
          <div className="home-board">
            <MiniBoard
              fen={chess ? chess.fen() : START_FEN}
              orientation={chess ? game.color : 'w'}
              themeId={state.boardTheme}
            />
          </div>
          <div className="home-hero-body">
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {chess ? `Your game against ${rival.name}` : 'Play a game'}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {chess
                ? `Move ${chess.moveNumber()}, ${chess.turn() === game.color ? 'your turn' : `${rival.name} to move`}`
                : 'Five rivals, from beginner to expert'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => onOpen(chess ? 'play' : 'new')} className="primary-button flex-1">
                {chess ? 'Continue' : 'Choose a rival'}
              </button>
              {chess && (
                <button type="button" onClick={() => onOpen('new')} className="action-button bg-transparent">
                  New game
                </button>
              )}
            </div>
          </div>
        </section>

        <div className="space-y-5">
          <nav aria-label="Training" className="menu-group">
            <ModeRow
              icon={Puzzle}
              title="Campaign"
              detail={`Solve tactics. Next: ${nextMission.title}`}
              status={`${solved}/${MISSIONS.length}`}
              onClick={() => onOpen('campaign')}
            />
            <ModeRow
              icon={Timer}
              title="Blitz"
              detail="Five puzzles in three minutes"
              status={state.blitzStats.bestScore ? `Best ${state.blitzStats.bestScore}` : null}
              onClick={() => onOpen('blitz')}
            />
            <ModeRow
              icon={Compass}
              title="Openings"
              detail="Reach move 10 without falling into a trap"
              status={`${state.openingStats.masteredSystems.length}/${OPENING_SYSTEMS.length}`}
              onClick={() => onOpen('openings')}
            />
            <ModeRow
              icon={BookOpen}
              title="Master games"
              detail="Find the move a grandmaster played"
              status={`${state.masterPlanStats.completed.length}/${MASTER_PLANS.length}`}
              onClick={() => onOpen('master')}
            />
          </nav>

          <nav aria-label="Your chess" className="menu-group">
            <ModeRow
              icon={Search}
              title="Review a game"
              detail="See where it turned, then replay your mistakes"
              onClick={() => onOpen('review')}
            />
            <ModeRow
              icon={ChartNoAxesColumn}
              title="Progress"
              detail={rewards ? `${rewards} daily reward${rewards > 1 ? 's' : ''} to claim` : 'Skills, weak spots and daily goals'}
              status={state.xp ? `${state.xp} XP` : null}
              onClick={() => onOpen('progress')}
            />
          </nav>
        </div>
      </div>
    </div>
  );
}
