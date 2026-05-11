import React, { useState, useEffect, useCallback } from 'react';

const GRID_SIZE = 10;

// Centralized Dynamic Styling
const cellStyle = (type, isPlayer) => {
  const base = {
    width: 40, height: 40,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 8, fontWeight: 700, boxSizing: 'border-box',
    transition: 'all 0.2s ease',
  };
  
  // If player is on a wall (during a shift), we still want to see the wall color
  if (isPlayer) return { ...base, background: type === 'wall' ? '#374151' : '#111827' };

  const map = {
    wall: { background: '#374151' }, // Disabled Gray
    path: { background: '#111827' }, // Dark/Onyx
    start: { background: '#1e3a8a', border: '2px solid #60a5fa' }, // Blue
    start_inactive: { background: '#7f1d1d' }, // Red (One-way gate)
    end: { background: '#14532d', border: '2px solid #4ade80' }, // Green
    superposition: { 
      background: '#7c3aed', 
      boxShadow: 'inset 0 0 10px #a78bfa',
    },
  };
  return { ...base, ...(map[type] || map.path) };
};

export default function App() {
  const [stage, setStage] = useState('prism');
  const [grid, setGrid] = useState([]);
  const [playerPos, setPlayerPos] = useState({ x: 0, y: 0 });
  const [endPos, setEndPos] = useState({ x: 9, y: 9 });
  const [supercount, setSupercount] = useState(0);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');

  // --- BFS PATHFINDER: Ensures user can actually finish the maze ---
  const canReach = useCallback((start, target, currentGrid) => {
    const queue = [start];
    const visited = new Set([`${start.x},${start.y}`]);
    const directions = [{x:0,y:1},{x:0,y:-1},{x:1,y:0},{x:-1,y:0}];

    while (queue.length > 0) {
      const {x, y} = queue.shift();
      if (x === target.x && y === target.y) return true;

      for (const dir of directions) {
        const nx = x + dir.x, ny = y + dir.y;
        const key = `${nx},${ny}`;
        if (nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE &&
            !visited.has(key) && currentGrid[ny][nx] !== 'wall' && currentGrid[ny][nx] !== 'start_inactive') {
          visited.add(key);
          queue.push({x: nx, y: ny});
        }
      }
    }
    return false;
  }, []);

  // --- GENERATION: Seed-and-Validate Loop ---
  const generateMaze = useCallback(() => {
    let attempts = 0;
    while (attempts < 50) {
      let g = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('wall'));
      for (let y = 0; y < GRID_SIZE; y++)
        for (let x = 0; x < GRID_SIZE; x++)
          if (Math.random() > 0.38) g[y][x] = 'path';

      const sy = Math.floor(Math.random() * 8) + 1;
      const ey = Math.floor(Math.random() * 8) + 1;
      const s = { x: 0, y: sy };
      const e = { x: 9, y: ey };
      g[sy][0] = 'start';
      g[ey][9] = 'end';

      if (canReach(s, e, g)) {
        let placed = 0;
        while (placed < 4) {
          const rx = Math.floor(Math.random() * 8) + 1;
          const ry = Math.floor(Math.random() * 8) + 1;
          if (g[ry][rx] === 'path') { g[ry][rx] = 'superposition'; placed++; }
        }
        setGrid(g);
        setPlayerPos(s);
        setEndPos(e);
        setSupercount(0);
        setError('');
        return;
      }
      attempts++;
    }
  }, [canReach]);

  useEffect(() => { if (stage === 'maze') generateMaze(); }, [stage, generateMaze]);

  // --- MOVEMENT: Logic for Collapsing and Expanding Paths ---
  const movePlayer = useCallback((dx, dy) => {
    const nx = playerPos.x + dx;
    const ny = playerPos.y + dy;
    if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) return;

    const cellType = grid[ny]?.[nx];
    if (!cellType || cellType === 'wall' || cellType === 'start_inactive') return;

    if (cellType === 'end') {
      if (supercount >= 3) setStage('success');
      else setError(`Resolve ${3 - supercount} more supercell(s) first!`);
      return;
    }

    const nextGrid = grid.map(row => [...row]);

    if (cellType === 'superposition') {
      // 1. Collapse the entry path
      nextGrid[playerPos.y][playerPos.x] = 'wall';
      
      // 2. Expand: Safely open random adjacent walls (Bounds checked X and Y)
      [{x:0,y:1},{x:0,y:-1},{x:1,y:0},{x:-1,y:0}].forEach(d => {
          const ex = nx + d.x;
          const ey = ny + d.y;
          if (ex >= 0 && ex < GRID_SIZE && ey >= 0 && ey < GRID_SIZE) {
              if (Math.random() > 0.5) nextGrid[ey][ex] = 'path';
          }
      });

      // 3. Verification: Only count if the path to end remains possible
      if (canReach({x: nx, y: ny}, endPos, nextGrid)) {
        setSupercount(s => s + 1);
      } else {
        nextGrid[playerPos.y][playerPos.x] = 'path'; // Fallback to keep user from being trapped
      }
      nextGrid[ny][nx] = 'path'; // Stabilize current cell
    }

    // Handle the Start -> Red transition
    if (grid[playerPos.y][playerPos.x] === 'start') nextGrid[playerPos.y][playerPos.x] = 'start_inactive';
    
    setGrid(nextGrid);
    setPlayerPos({ x: nx, y: ny });
    setError('');
  }, [grid, playerPos, supercount, endPos, canReach]);

  // Keyboard Event Listeners
  useEffect(() => {
    const handle = (e) => {
      if (stage !== 'maze') return;
      if (e.key === 'ArrowUp') { e.preventDefault(); movePlayer(0, -1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); movePlayer(0, 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); movePlayer(-1, 0); }
      if (e.key === 'ArrowRight') { e.preventDefault(); movePlayer(1, 0); }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [stage, movePlayer]);

  // --- UI RENDER STAGES ---

  if (stage === 'prism') return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem', fontFamily: 'sans-serif' }}>
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: '2rem', maxWidth: 380, width: '100%', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>Verify you are human</h2>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'conic-gradient(#6366f1, #a855f7, #ec4899, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 9, fontWeight: 700, letterSpacing: '0.05em' }}>PRISM</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: '1.5rem' }}>
          <input type="checkbox" id="hcheck" checked={checked} onChange={e => setChecked(e.target.checked)} style={{ width: 20, height: 20, cursor: 'pointer', accentColor: '#6366f1' }} />
          <label htmlFor="hcheck" style={{ fontSize: 15, cursor: 'pointer' }}>I am a human</label>
        </div>
        <button onClick={() => { if (checked) setStage('maze'); }} style={{ width: '100%', padding: '10px', background: checked ? '#111' : '#ccc', color: '#fff', border: 'none', borderRadius: 6, fontSize: 14, fontWeight: 500, cursor: checked ? 'pointer' : 'not-allowed' }}>
          Submit
        </button>
      </div>
    </div>
  );

  if (stage === 'success') return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4rem', gap: '1rem', fontFamily: 'sans-serif' }}>
      <div style={{ fontSize: 48 }}>✓</div>
      <div style={{ fontSize: 22, fontWeight: 500, color: '#16a34a' }}>User authenticated</div>
      <p style={{ color: '#666', fontSize: 14 }}>All superposition cells resolved. Gateway cleared.</p>
      <button onClick={() => { setStage('prism'); setChecked(false); }} style={{ padding: '8px 20px', border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer', background: '#fff' }}>Start over</button>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '1.5rem', gap: '1rem', fontFamily: 'sans-serif' }}>
      <div style={{ fontSize: 13, color: '#555', fontWeight: 500 }}>
        Supercells resolved: <strong style={{ color: supercount >= 3 ? '#16a34a' : '#111' }}>{supercount} / 3</strong>
      </div>
      {error && <div style={{ color: '#dc2626', fontSize: 13, background: '#fee2e2', padding: '4px 12px', borderRadius: 4 }}>{error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${GRID_SIZE}, 40px)`, gap: 2, background: '#1f2937', padding: 4, borderRadius: 8, border: '2px solid #374151', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
        {grid.map((row, y) => row.map((cell, x) => {
          const isPlayer = x === playerPos.x && y === playerPos.y;
          return (
            <div key={`${x}-${y}`} style={cellStyle(cell, isPlayer)}>
              {isPlayer
                ? <div style={{ width: 22, height: 22, background: 'white', borderRadius: '50%', boxShadow: '0 0 8px rgba(255,255,255,0.9)' }} />
                : cell === 'start' ? <span style={{ color: '#93c5fd' }}>S</span>
                : cell === 'end' ? <span style={{ color: '#86efac' }}>E</span>
                : cell === 'superposition' ? <span style={{ color: '#ddd6fe' }}>⟨ψ⟩</span>
                : null}
            </div>
          );
        }))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <button onClick={() => movePlayer(0, -1)} style={{ width: 45, height: 45, fontSize: 18, cursor: 'pointer', border: '1px solid #ccc', borderRadius: 8, background: '#fff', boxShadow: '0 2px 0 #ddd' }}>↑</button>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={() => movePlayer(-1, 0)} style={{ width: 45, height: 45, fontSize: 18, cursor: 'pointer', border: '1px solid #ccc', borderRadius: 8, background: '#fff', boxShadow: '0 2px 0 #ddd' }}>←</button>
          <button onClick={() => movePlayer(0, 1)} style={{ width: 45, height: 45, fontSize: 18, cursor: 'pointer', border: '1px solid #ccc', borderRadius: 8, background: '#fff', boxShadow: '0 2px 0 #ddd' }}>↓</button>
          <button onClick={() => movePlayer(1, 0)} style={{ width: 45, height: 45, fontSize: 18, cursor: 'pointer', border: '1px solid #ccc', borderRadius: 8, background: '#fff', boxShadow: '0 2px 0 #ddd' }}>→</button>
        </div>
        <button onClick={generateMaze} style={{ marginTop: 12, padding: '10px 24px', border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer', background: '#fff', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>↻ Rehash Matrix</button>
        <span style={{ fontSize: 11, color: '#888', marginTop: 4 }}>Touch or Arrow keys supported</span>
      </div>
    </div>
  );
}