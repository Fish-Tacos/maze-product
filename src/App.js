import React, { useState, useEffect, useCallback, useRef } from 'react';

// ─── Constants ────────────────────────────────────────────────────────────────
const COLS = 15;
const ROWS = 15;
const START = { x: 0, y: 0 };
const END = { x: COLS - 1, y: ROWS - 1 };

const CELL = { WALL: 0, PATH: 1, SUPER: 2, START: 3, END: 4 };

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

const WORD_CHALLENGES = [
  { q: 'What is 3 + 4?', a: '7' },
  { q: 'Name a primary color', a: null, options: ['red', 'blue', 'yellow'] },
  { q: 'What comes after Wednesday?', a: 'thursday' },
  { q: 'How many sides does a triangle have?', a: '3' },
  { q: 'What is the opposite of hot?', a: 'cold' },
  { q: 'What is 10 - 6?', a: '4' },
  { q: 'Name an ocean', a: null, options: ['atlantic', 'pacific', 'indian', 'arctic'] },
  { q: 'How many days in a week?', a: '7' },
];

// ─── BFS Utilities ────────────────────────────────────────────────────────────
function bfs(grid, from, to) {
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [from];
  visited[from.y][from.x] = true;
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !visited[ny][nx] && grid[ny][nx] !== CELL.WALL) {
        visited[ny][nx] = true;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return false;
}

function countSupersOnPath(grid, from, to) {
  // BFS that tracks superposition count on shortest path
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [{ ...from, supers: 0 }];
  visited[from.y][from.x] = true;
  let maxSupers = 0;
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      maxSupers = Math.max(maxSupers, cur.supers);
      continue;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !visited[ny][nx] && grid[ny][nx] !== CELL.WALL) {
        visited[ny][nx] = true;
        const isSuper = grid[ny][nx] === CELL.SUPER ? 1 : 0;
        queue.push({ x: nx, y: ny, supers: cur.supers + isSuper });
      }
    }
  }
  return maxSupers;
}

function getPathCells(grid, from, to) {
  // Returns cells on BFS path (for super placement)
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const prev = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const queue = [from];
  visited[from.y][from.x] = true;
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      // Trace back
      const path = [];
      let c = cur;
      while (c) { path.push(c); c = prev[c.y][c.x]; }
      return path.reverse();
    }
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !visited[ny][nx] && grid[ny][nx] !== CELL.WALL) {
        visited[ny][nx] = true;
        prev[ny][nx] = cur;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return [];
}

// ─── Maze Generation ──────────────────────────────────────────────────────────
function generateMaze() {
  for (let attempt = 0; attempt < 200; attempt++) {
    const grid = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => (Math.random() < 0.30 ? CELL.WALL : CELL.PATH))
    );

    // Force start/end open
    grid[START.y][START.x] = CELL.START;
    grid[END.y][END.x] = CELL.END;

    // Ensure path exists
    if (!bfs(grid, START, END)) continue;

    // Place 4 mandatory supers on path cells (not start/end)
    const pathCells = getPathCells(grid, START, END).filter(
      c => !(c.x === START.x && c.y === START.y) && !(c.x === END.x && c.y === END.y)
    );

    // Require path long enough to space 4 supers without clustering
    if (pathCells.length < 8) continue;

    // Divide path into 4 equal segments — place one super per segment
    // Using midpoint of each segment to guarantee spacing
    const segLen = Math.floor(pathCells.length / 4);
    const placed = new Set();
    for (let i = 0; i < 4; i++) {
      const segStart = i * segLen;
      const segEnd = (i === 3) ? pathCells.length - 1 : (i + 1) * segLen - 1;
      const mid = Math.floor((segStart + segEnd) / 2);
      const c = pathCells[mid];
      if (c && !placed.has(`${c.x},${c.y}`)) {
        grid[c.y][c.x] = CELL.SUPER;
        placed.add(`${c.x},${c.y}`);
      }
    }

    // Verify ≥3 supers on path
    if (countSupersOnPath(grid, START, END) >= 3) return grid;
  }

  // Fallback: carved corridor with guaranteed supers
  return buildFallbackMaze();
}

function buildFallbackMaze() {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(CELL.WALL));

  // Carve snake path
  const path = [];
  for (let x = 0; x < COLS; x++) path.push({ x, y: 0 });
  for (let y = 0; y < ROWS; y++) path.push({ x: COLS - 1, y });
  for (let x = COLS - 1; x >= 0; x--) path.push({ x, y: ROWS - 1 });

  path.forEach(p => { grid[p.y][p.x] = CELL.PATH; });

  // Place supers at quarters
  const step = Math.floor(path.length / 4);
  [1, 2, 3, 4].forEach(i => {
    const c = path[step * i];
    if (c && !(c.x === START.x && c.y === START.y) && !(c.x === END.x && c.y === END.y)) {
      grid[c.y][c.x] = CELL.SUPER;
    }
  });

  grid[START.y][START.x] = CELL.START;
  grid[END.y][END.x] = CELL.END;
  return grid;
}

// ─── Collapse Logic ───────────────────────────────────────────────────────────
function collapseSuper(grid, pos, origin) {
  const newGrid = grid.map(r => [...r]);

  // Mark the super cell as plain path
  newGrid[pos.y][pos.x] = CELL.PATH;

  // Wall off all adjacent non-origin cells
  const walledCells = [];
  for (const d of DIRS) {
    const nx = pos.x + d.dx;
    const ny = pos.y + d.dy;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
    if (nx === origin.x && ny === origin.y) continue;
    if (newGrid[ny][nx] === CELL.WALL) continue;
    if (nx === END.x && ny === END.y) continue;
    newGrid[ny][nx] = CELL.WALL;
    walledCells.push({ x: nx, y: ny });
  }

  // Check if path still exists
  if (!bfs(newGrid, pos, END)) {
    // Carve a new path by reopening walls progressively
    const restored = carveNewPath(newGrid, pos, END, walledCells);
    if (!restored) return null; // abort collapse
  }

  // Ensure ≥3 supers remain on path
  ensureMinSupers(newGrid, pos);

  return newGrid;
}

function carveNewPath(grid, from, to, candidates) {
  // Try restoring walled cells one by one until path exists
  const shuffled = [...candidates].sort(() => Math.random() - 0.5);
  for (const c of shuffled) {
    grid[c.y][c.x] = CELL.PATH;
    if (bfs(grid, from, to)) return true;
  }
  // If still no path, open more walls via BFS corridor
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (grid[y][x] === CELL.WALL && !(x === START.x && y === START.y)) {
        grid[y][x] = CELL.PATH;
        if (bfs(grid, from, to)) return true;
        grid[y][x] = CELL.WALL;
      }
    }
  }
  return false;
}

function ensureMinSupers(grid, currentPos) {
  const count = countSupersOnPath(grid, currentPos, END);
  if (count >= 3) return;

  const path = getPathCells(grid, currentPos, END).filter(
    c => !(c.x === currentPos.x && c.y === currentPos.y) &&
         !(c.x === END.x && c.y === END.y) &&
         grid[c.y][c.x] === CELL.PATH
  );

  const shuffled = [...path].sort(() => Math.random() - 0.5);
  let added = 0;
  for (const c of shuffled) {
    if (count + added >= 3) break;
    grid[c.y][c.x] = CELL.SUPER;
    added++;
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PRISM() {
  const [stage, setStage] = useState('gateway'); // gateway | maze | challenge | blocked | success
  const [grid, setGrid] = useState(() => generateMaze());
  const [player, setPlayer] = useState(START);
  const [supersTraversed, setSupersTraversed] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [flashCells, setFlashCells] = useState({});
  const [challenge, setChallenge] = useState(null);
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeError, setChallengeError] = useState('');
  const [completionTime, setCompletionTime] = useState(0);
  const timerRef = useRef(null);

  // Timer
  useEffect(() => {
    if (timerActive) {
      timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [timerActive]);

  const getChallenge = useCallback(() => {
    return WORD_CHALLENGES[Math.floor(Math.random() * WORD_CHALLENGES.length)];
  }, []);

  const resetMaze = useCallback(() => {
    setGrid(generateMaze());
    setPlayer(START);
    setSupersTraversed(0);
    setElapsed(0);
    setTimerActive(false);
    setFlashCells({});
    setChallenge(null);
    setChallengeInput('');
    setChallengeError('');
  }, []);

  const flash = useCallback((cells, type) => {
    const update = {};
    cells.forEach(c => { update[`${c.x},${c.y}`] = type; });
    setFlashCells(update);
    setTimeout(() => setFlashCells({}), 600);
  }, []);

  const movePlayer = useCallback((dx, dy) => {
    if (stage !== 'maze') return;

    const nx = player.x + dx;
    const ny = player.y + dy;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return;

    const cell = grid[ny][nx];
    if (cell === CELL.WALL) return;

    // Start timer on first move
    if (!timerActive) setTimerActive(true);

    if (cell === CELL.END) {
      if (supersTraversed < 3) return; // silently block — must traverse 3 supers
      setTimerActive(false);
      const t = elapsed;
      setCompletionTime(t);
      if (t < 4) {
        setStage('blocked');
      } else if (t < 8) {
        setChallenge(getChallenge());
        setStage('challenge');
      } else {
        setStage('success');
      }
      return;
    }

    if (cell === CELL.SUPER) {
      const origin = player;
      const result = collapseSuper(grid, { x: nx, y: ny }, origin);
      if (result) {
        setGrid(result);
        setPlayer({ x: nx, y: ny });
        setSupersTraversed(s => s + 1);

        // Flash walled cells red, new supers cyan
        const walledFlash = [];
        const superFlash = [];
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (grid[y][x] !== CELL.WALL && result[y][x] === CELL.WALL) walledFlash.push({ x, y });
            if (grid[y][x] !== CELL.SUPER && result[y][x] === CELL.SUPER) superFlash.push({ x, y });
          }
        }
        const allFlash = {};
        walledFlash.forEach(c => { allFlash[`${c.x},${c.y}`] = 'collapse'; });
        superFlash.forEach(c => { allFlash[`${c.x},${c.y}`] = 'spawn'; });
        setFlashCells(allFlash);
        setTimeout(() => setFlashCells({}), 600);
      }
      return;
    }

    setPlayer({ x: nx, y: ny });
  }, [stage, player, grid, timerActive, elapsed, supersTraversed, getChallenge, flash]);

  // Keyboard
  useEffect(() => {
    const handler = (e) => {
      if (stage !== 'maze') return;
      const map = {
        ArrowUp: [0, -1], ArrowDown: [0, 1],
        ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
      };
      const move = map[e.key];
      if (move) { e.preventDefault(); movePlayer(...move); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [stage, movePlayer]);

  const submitChallenge = useCallback(() => {
    if (!challenge) return;
    const ans = challengeInput.trim().toLowerCase();
    const correct = challenge.options
      ? challenge.options.includes(ans)
      : ans === challenge.a;
    if (correct) {
      setStage('success');
    } else {
      setChallengeError('Incorrect. Try again.');
    }
  }, [challenge, challengeInput]);

  // ─── Cell Renderer ──────────────────────────────────────────────────────────
  const renderCell = (cell, x, y) => {
    const isPlayer = player.x === x && player.y === y;
    const key = `${x},${y}`;
    const fType = flashCells[key];

    let bg = '#0a0e1a';
    let border = '1px solid #1a2040';
    let content = null;
    let extra = {};

    if (cell === CELL.WALL) {
      bg = '#050810';
      border = '1px solid #0d1020';
    } else if (cell === CELL.START) {
      bg = '#001a33';
      border = '1px solid #0066cc';
      content = <span style={{ fontSize: 7, color: '#4db8ff', fontWeight: 700, letterSpacing: 1 }}>START</span>;
    } else if (cell === CELL.END) {
      bg = '#001a1a';
      border = '1px solid #00cc99';
      content = <span style={{ fontSize: 7, color: '#00ffcc', fontWeight: 700, letterSpacing: 1 }}>END</span>;
    } else if (cell === CELL.SUPER) {
      bg = fType === 'spawn' ? '#002244' : '#0d0d2e';
      border = fType === 'spawn' ? '1px solid #00eeff' : '1px solid #4040cc';
      extra = {
        animation: 'superPulse 1.8s ease-in-out infinite',
        boxShadow: '0 0 8px #4040cc88 inset',
      };
      content = <span style={{ fontSize: 14, color: fType === 'spawn' ? '#00eeff' : '#8080ff' }}>◈</span>;
    } else {
      // PATH
      bg = fType === 'collapse' ? '#330000' : '#0d1428';
      border = fType === 'collapse' ? '1px solid #cc0000' : '1px solid #1a2a50';
    }

    if (isPlayer) {
      content = <span style={{ fontSize: 16 }}>◉</span>;
      bg = cell === CELL.SUPER ? '#001133' : '#0a1a3a';
      extra = { ...extra, boxShadow: '0 0 12px #4db8ff88' };
    }

    // Highlight reachable adjacent cells
    const isAdjacent = stage === 'maze' && !isPlayer &&
      ((Math.abs(x - player.x) === 1 && y === player.y) ||
       (Math.abs(y - player.y) === 1 && x === player.x)) &&
      cell !== CELL.WALL;

    if (isAdjacent) {
      border = '1px solid #2255aa';
    }

    return (
      <div
        key={key}
        onClick={() => {
          if (isAdjacent || (isPlayer)) {
            const dx = x - player.x;
            const dy = y - player.y;
            movePlayer(dx, dy);
          }
        }}
        style={{
          width: 42,
          height: 42,
          background: bg,
          border,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isAdjacent ? 'pointer' : 'default',
          transition: 'background 0.15s, border 0.15s',
          position: 'relative',
          ...extra,
        }}
      >
        {content}
      </div>
    );
  };

  const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  // ─── Stages ─────────────────────────────────────────────────────────────────

  if (stage === 'gateway') {
    return (
      <div style={styles.root}>
        <style>{CSS}</style>
        <div style={styles.gateway}>
          <div style={styles.logoMark}>◈</div>
          <h1 style={styles.title}>PRISM</h1>
          <p style={styles.subtitle}>Proof of Reasoning via Inferred Superposition Mechanics</p>
          <p style={styles.instruction}>Navigate the maze through quantum gates to verify you are human.</p>
          <button style={styles.btn} onClick={() => setStage('maze')}>Begin Verification</button>
        </div>
      </div>
    );
  }

  if (stage === 'blocked') {
    return (
      <div style={styles.root}>
        <style>{CSS}</style>
        <div style={styles.overlay}>
          <div style={{ ...styles.overlayBox, borderColor: '#cc0000' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⚠</div>
            <h2 style={{ ...styles.overlayTitle, color: '#ff4444' }}>VERIFICATION FAILED</h2>
            <p style={styles.overlayText}>Completion time ({completionTime}s) outside human parameters.</p>
            <button style={{ ...styles.btn, marginTop: 24 }} onClick={() => { resetMaze(); setStage('maze'); }}>
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'challenge') {
    return (
      <div style={styles.root}>
        <style>{CSS}</style>
        <div style={styles.overlay}>
          <div style={styles.overlayBox}>
            <p style={{ color: '#aab', fontSize: 13, marginBottom: 8, letterSpacing: 2 }}>SECONDARY VERIFICATION</p>
            <h2 style={styles.overlayTitle}>{challenge?.q}</h2>
            <input
              style={styles.input}
              value={challengeInput}
              onChange={e => { setChallengeInput(e.target.value); setChallengeError(''); }}
              onKeyDown={e => e.key === 'Enter' && submitChallenge()}
              placeholder="Your answer"
              autoFocus
            />
            {challengeError && <p style={{ color: '#ff6666', fontSize: 13, marginTop: 8 }}>{challengeError}</p>}
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              <button style={styles.btn} onClick={submitChallenge}>Submit</button>
              <button style={{ ...styles.btn, background: 'transparent', color: '#667' }}
                onClick={() => setChallenge(getChallenge())}>
                New Question
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'success') {
    return (
      <div style={styles.root}>
        <style>{CSS}</style>
        <div style={styles.overlay}>
          <div style={{ ...styles.overlayBox, borderColor: '#00cc99', animation: 'fadeIn 0.5s ease' }}>
            <div style={{ fontSize: 52, marginBottom: 12 }}>✓</div>
            <h2 style={{ ...styles.overlayTitle, color: '#00ffcc', fontSize: 36, letterSpacing: 4 }}>
              SUCCESS
            </h2>
            <h3 style={{ color: '#00cc99', fontSize: 22, letterSpacing: 6, margin: '8px 0 20px' }}>
              VERIFIED
            </h3>
            <p style={{ color: '#667', fontSize: 13 }}>
              Completed in {formatTime(completionTime)} · {supersTraversed} quantum gates traversed
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ─── Maze Stage ─────────────────────────────────────────────────────────────
  return (
    <div style={styles.root}>
      <style>{CSS}</style>

      <div style={styles.header}>
        <span style={styles.brand}>◈ PRISM</span>
        <span style={styles.timer}>{formatTime(elapsed)}</span>
        <span style={styles.gateCount}>{Math.min(supersTraversed, 3)}/3 gates</span>
      </div>

      <p style={styles.hint}>Navigate ◉ to END — entering ◈ cells collapses and reshapes the maze.</p>

      <div style={styles.mazeWrapper}>
        {grid.map((row, y) => (
          <div key={y} style={{ display: 'flex' }}>
            {row.map((cell, x) => renderCell(cell, x, y))}
          </div>
        ))}

        {stage === 'success' && (
          <div style={styles.successOverlay}>
            <span style={styles.successText}>SUCCESS — VERIFIED</span>
          </div>
        )}
      </div>

      {/* D-pad */}
      <div style={styles.dpad}>
        <div style={styles.dpadRow}>
          <button style={styles.dpadBtn} onClick={() => movePlayer(0, -1)}>▲</button>
        </div>
        <div style={styles.dpadRow}>
          <button style={styles.dpadBtn} onClick={() => movePlayer(-1, 0)}>◀</button>
          <div style={styles.dpadCenter} />
          <button style={styles.dpadBtn} onClick={() => movePlayer(1, 0)}>▶</button>
        </div>
        <div style={styles.dpadRow}>
          <button style={styles.dpadBtn} onClick={() => movePlayer(0, 1)}>▼</button>
        </div>
      </div>

      <button style={{ ...styles.btn, marginTop: 20, fontSize: 12, padding: '8px 20px', opacity: 0.5 }}
        onClick={() => { resetMaze(); }}>
        Reset Maze
      </button>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const styles = {
  root: {
    minHeight: '100vh',
    background: '#060912',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: "'Courier New', monospace",
    color: '#c0cce0',
    padding: 20,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 32,
    marginBottom: 12,
    width: '100%',
    maxWidth: 560,
    justifyContent: 'space-between',
  },
  brand: {
    fontSize: 16,
    color: '#4488cc',
    letterSpacing: 3,
    fontWeight: 700,
  },
  timer: {
    fontSize: 28,
    color: '#88aadd',
    fontWeight: 700,
    letterSpacing: 4,
    fontVariantNumeric: 'tabular-nums',
  },
  gateCount: {
    fontSize: 13,
    color: '#446688',
    letterSpacing: 2,
  },
  hint: {
    fontSize: 12,
    color: '#445566',
    letterSpacing: 1,
    marginBottom: 16,
    textAlign: 'center',
  },
  mazeWrapper: {
    position: 'relative',
    border: '1px solid #1a2a50',
    boxShadow: '0 0 40px #00224488',
  },
  gateway: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    maxWidth: 420,
    textAlign: 'center',
  },
  logoMark: {
    fontSize: 64,
    color: '#4466cc',
    animation: 'superPulse 2s ease-in-out infinite',
    marginBottom: 8,
  },
  title: {
    fontSize: 48,
    letterSpacing: 12,
    color: '#88aaee',
    margin: 0,
    fontWeight: 700,
  },
  subtitle: {
    fontSize: 11,
    color: '#334466',
    letterSpacing: 2,
    margin: 0,
  },
  instruction: {
    fontSize: 14,
    color: '#667788',
    lineHeight: 1.6,
    margin: '8px 0',
  },
  btn: {
    background: '#0a1a3a',
    color: '#4db8ff',
    border: '1px solid #224488',
    padding: '12px 32px',
    fontSize: 14,
    letterSpacing: 3,
    cursor: 'pointer',
    fontFamily: "'Courier New', monospace",
    transition: 'all 0.2s',
  },
  dpad: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    marginTop: 20,
    gap: 4,
  },
  dpadRow: {
    display: 'flex',
    gap: 4,
    alignItems: 'center',
  },
  dpadBtn: {
    width: 44,
    height: 44,
    background: '#0a1428',
    border: '1px solid #1a2a50',
    color: '#4488cc',
    fontSize: 16,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: "'Courier New', monospace",
    transition: 'background 0.1s',
  },
  dpadCenter: {
    width: 44,
    height: 44,
    background: '#050810',
    border: '1px solid #0d1528',
  },
  overlay: {
    minHeight: '100vh',
    background: '#060912',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: "'Courier New', monospace",
  },
  overlayBox: {
    border: '1px solid #224488',
    padding: '40px 50px',
    textAlign: 'center',
    background: '#080e1e',
    maxWidth: 400,
  },
  overlayTitle: {
    fontSize: 24,
    color: '#88aaee',
    letterSpacing: 4,
    margin: '0 0 16px',
  },
  overlayText: {
    color: '#667788',
    fontSize: 14,
    lineHeight: 1.6,
  },
  input: {
    background: '#0a1428',
    border: '1px solid #224488',
    color: '#c0cce0',
    padding: '10px 16px',
    fontSize: 14,
    fontFamily: "'Courier New', monospace",
    width: '100%',
    marginTop: 16,
    outline: 'none',
    letterSpacing: 1,
  },
  successOverlay: {
    position: 'absolute',
    inset: 0,
    background: '#060912dd',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successText: {
    fontSize: 28,
    color: '#00ffcc',
    letterSpacing: 4,
    fontWeight: 700,
    textShadow: '0 0 30px #00ffcc88',
    animation: 'fadeIn 0.5s ease',
  },
};

// ─── CSS Animations ──────────────────────────────────────────────────────────
const CSS = `
  @keyframes superPulse {
    0%, 100% { opacity: 1; box-shadow: 0 0 8px #4040cc88 inset; }
    50% { opacity: 0.7; box-shadow: 0 0 16px #6060ff88 inset; }
  }
  @keyframes fadeIn {
    from { opacity: 0; transform: scale(0.95); }
    to { opacity: 1; transform: scale(1); }
  }
  button:hover { filter: brightness(1.3); }
`;