/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable no-unused-vars */
import { useState, useEffect, useRef, useCallback } from "react";
import { db } from "./firebase";
import {
  collection, addDoc, getDocs, updateDoc,
  deleteDoc, doc, orderBy, query
} from "firebase/firestore";
import "./App.css";

const COLORS = ["c0","c1","c2","c3","c4","c5","c6","c7"];

const NOTE_W = 210;
const NOTE_H = 155;
const TOPBAR = 64;
const PAD    = 22;

function seededRand(seed, min, max) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
  return min + ((h >>> 0) % 1000) / 1000 * (max - min);
}

function initialPosition(id, index, boardW) {
  const cols = Math.max(1, Math.floor((boardW - PAD) / (NOTE_W + PAD)));
  const col  = index % cols;
  const row  = Math.floor(index / cols);
  const jx   = seededRand(id + "x", -12, 12);
  const jy   = seededRand(id + "y", -8, 8);
  return {
    x: PAD + col * (NOTE_W + PAD) + jx,
    y: PAD + row * (NOTE_H + PAD + 16) + jy,
  };
}

function formatDate(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}

function StickyNote({ note, index, pos, onEdit, onDelete, onDragEnd }) {
  const [editing,  setEditing]  = useState(false);
  const [text,     setText]     = useState(note.text);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState(pos);

  useEffect(() => { setPosition(pos); }, [pos]);

  const color = COLORS[index % COLORS.length];

  const onMouseDown = useCallback((e) => {
    if (editing) return;
    if (e.button !== 0) return;
    e.preventDefault();

    const startX = e.clientX - position.x;
    const startY = e.clientY - position.y;
    setDragging(true);

    const onMove = (me) => {
      setPosition({ x: me.clientX - startX, y: me.clientY - startY });
    };

    const onUp = (me) => {
      const fx = me.clientX - startX;
      const fy = me.clientY - startY;
      setDragging(false);
      setPosition({ x: fx, y: fy });
      onDragEnd(note.id, { x: fx, y: fy });
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup",   onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup",   onUp);
  }, [editing, position, note.id, onDragEnd]);

  const onTouchStart = useCallback((e) => {
    if (editing) return;
    const touch  = e.touches[0];
    const startX = touch.clientX - position.x;
    const startY = touch.clientY - position.y;
    setDragging(true);

    const onMove = (te) => {
      const t = te.touches[0];
      setPosition({ x: t.clientX - startX, y: t.clientY - startY });
    };

    const onEnd = (te) => {
      const t  = te.changedTouches[0];
      const fx = t.clientX - startX;
      const fy = t.clientY - startY;
      setDragging(false);
      setPosition({ x: fx, y: fy });
      onDragEnd(note.id, { x: fx, y: fy });
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend",  onEnd);
    };

    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend",  onEnd);
  }, [editing, position, note.id, onDragEnd]);

  const handleSave = () => {
    if (!text.trim()) return;
    onEdit(note.id, text);
    setEditing(false);
  };

  const handleCancel = () => {
    setText(note.text);
    setEditing(false);
  };

  return (
    <div
      className={`sticky ${color} ${dragging ? "dragging" : ""}`}
      style={{
        left:      position.x,
        top:       position.y,
        transform: dragging ? `scale(1.05) rotate(1.5deg)` : `rotate(${seededRand(note.id + "r", -2.5, 2.5)}deg)`,
        zIndex:    dragging ? 9999 : index + 1,
        animationDelay: `${index * 0.045}s`,
      }}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
    >
      {/* Thin top accent stripe */}
      <div className="card-stripe" />

      <div className="card-header">
        <span className="card-dot" />
        <div className="sticky-actions">
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => { setText(note.text); setEditing(true); }}
            title="Edit"
          >✎</button>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => onDelete(note.id)}
            title="Delete"
          >✕</button>
        </div>
      </div>

      {editing ? (
        <div className="sticky-edit" onMouseDown={(e) => e.stopPropagation()}>
          <textarea
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSave(); }
              if (e.key === "Escape") handleCancel();
            }}
          />
          <div className="edit-btns">
            <button className="btn-discard" onClick={handleCancel}>Cancel</button>
            <button className="btn-confirm" onClick={handleSave}>Save</button>
          </div>
        </div>
      ) : (
        <div className="card-body">
          <p className="sticky-text">{note.text}</p>
          <span className="sticky-date">{formatDate(note.createdAt)}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [noteText,  setNoteText]  = useState("");
  const [notes,     setNotes]     = useState([]);
  const [positions, setPositions] = useState({});
  const [loading,   setLoading]   = useState(false);
  const boardRef = useRef(null);
  const [boardW, setBoardW] = useState(window.innerWidth);

  useEffect(() => {
    const obs = new ResizeObserver(([e]) => setBoardW(e.contentRect.width));
    if (boardRef.current) obs.observe(boardRef.current);
    return () => obs.disconnect();
  }, []);

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    try {
      const q       = query(collection(db, "notes"), orderBy("createdAt", "desc"));
      const snap    = await getDocs(q);
      const fetched = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setNotes(fetched);

      setPositions((prev) => {
        const next = { ...prev };
        fetched.forEach((n, i) => {
          if (!next[n.id]) {
            next[n.id] = (n.posX !== undefined && n.posY !== undefined)
              ? { x: n.posX, y: n.posY }
              : initialPosition(n.id, i, boardW);
          }
        });
        return next;
      });
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [boardW]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const addNote = async () => {
    if (!noteText.trim()) return;
    try {
      const newPos = initialPosition("new" + Date.now(), notes.length, boardW);
      await addDoc(collection(db, "notes"), {
        text: noteText,
        createdAt: new Date(),
        posX: newPos.x,
        posY: newPos.y,
      });
      setNoteText("");
      fetchNotes();
    } catch { alert("Couldn't save note."); }
  };

  const editNote = async (id, newText) => {
    try {
      await updateDoc(doc(db, "notes", id), { text: newText });
      setNotes((prev) => prev.map((n) => n.id === id ? { ...n, text: newText } : n));
    } catch { alert("Couldn't update note."); }
  };

  const deleteNote = async (id) => {
    if (!window.confirm("Remove this note?")) return;
    try {
      await deleteDoc(doc(db, "notes", id));
      setNotes((prev) => prev.filter((n) => n.id !== id));
      setPositions((prev) => { const n = { ...prev }; delete n[id]; return n; });
    } catch { alert("Couldn't delete note."); }
  };

  const handleDragEnd = useCallback(async (id, newPos) => {
    setPositions((prev) => ({ ...prev, [id]: newPos }));
    try {
      await updateDoc(doc(db, "notes", id), { posX: newPos.x, posY: newPos.y });
    } catch { /* non-critical */ }
  }, []);

  const canvasH = Math.max(
    window.innerHeight - TOPBAR,
    ...Object.values(positions).map((p) => p.y + NOTE_H + 60)
  );

  return (
    <>
      <div className="topbar">
        <div className="topbar-left">
          <h1>My <em>Board</em></h1>
          <p>your thoughts, floating freely</p>
        </div>
        <div className="topbar-right">
          <div className="add-form">
            <input
              type="text"
              placeholder="Write something..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()}
            />
            <button onClick={addNote}>+ Add</button>
          </div>
          <span className="count-badge">{notes.length} notes</span>
        </div>
      </div>

      <div className="board" ref={boardRef}>
        <div className="board-canvas" style={{ height: canvasH }}>
          {!loading && notes.length === 0 && (
            <div className="empty-state">
              <p>Nothing here yet,<br />write your first note above.</p>
            </div>
          )}
          {notes.map((n, i) => {
            const pos = positions[n.id] || initialPosition(n.id, i, boardW);
            return (
              <StickyNote
                key={n.id}
                note={n}
                index={i}
                pos={pos}
                onEdit={editNote}
                onDelete={deleteNote}
                onDragEnd={handleDragEnd}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}