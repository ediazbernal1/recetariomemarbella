import React, { useState, useEffect, useRef } from 'react';
import { Plus, Search, ArrowLeft, Camera, Trash2, X, ChefHat, LogIn, LogOut, Edit2 } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://icpcqyakjzztyvmgbbxl.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImljcGNxeWFranp6dHl2bWdiYnhsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg4Njc5ODMsImV4cCI6MjA5NDQ0Mzk4M30._p5ZivRupFuKa4gF8ussITfQvmODOJ0RasFA38Kg_po';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const VENUES = [
  { id: 'oasis-pool', name: 'Oasis Pool', accent: '#0891b2' },
  { id: 'oasis-grill', name: 'Oasis Grill', accent: '#c2410c' },
  { id: 'library', name: 'Library', accent: '#7c3aed' },
  { id: 'la-neta', name: 'La Neta', accent: '#059669' },
];

export default function Recetario() {
  const [view, setView] = useState('home');
  const [activeVenue, setActiveVenue] = useState(null);
  const [activeDish, setActiveDish] = useState(null);
  const [editingDish, setEditingDish] = useState(null);
  const [dishes, setDishes] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadDishes = async () => {
    try {
      const { data, error } = await supabase
        .from('dishes')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const grouped = {};
      (data || []).forEach(d => {
        if (!grouped[d.venue]) grouped[d.venue] = [];
        grouped[d.venue].push(d);
      });
      setDishes(grouped);
    } catch (e) {
      console.error('Error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDishes();
    const channel = supabase
      .channel('dishes-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dishes' }, () => loadDishes())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const saveDish = async (dish) => {
    try {
      const { error } = await supabase.from('dishes').upsert({
        id: dish.id, venue: dish.venue, name: dish.name,
        description: dish.description, ingredients: dish.ingredients,
        steps: dish.steps, notes: dish.notes, photo: dish.photo,
      });
      if (error) throw error;
      await loadDishes();
      return true;
    } catch (e) {
      alert('Error al guardar: ' + e.message);
      return false;
    }
  };

  const deleteDish = async (dish) => {
    try {
      const { error } = await supabase.from('dishes').delete().eq('id', dish.id);
      if (error) throw error;
      await loadDishes();
      return true;
    } catch (e) {
      alert('Error: ' + e.message);
      return false;
    }
  };

  if (loading) {
    return (
      <div style={styles.loadingScreen}>
        <ChefHat size={32} style={{ color: '#1a1a1a' }} />
        <div style={styles.loadingText}>Cargando recetario…</div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <style>{globalCSS}</style>

      {showLogin && (
        <LoginModal onClose={() => setShowLogin(false)} onSuccess={() => setShowLogin(false)} />
      )}

      {view === 'home' && (
        <HomeView
          dishes={dishes}
          user={user}
          onSelectVenue={(v) => { setActiveVenue(v); setView('venue'); }}
          onLogin={() => setShowLogin(true)}
          onLogout={() => supabase.auth.signOut()}
        />
      )}

      {view === 'venue' && activeVenue && (
        <VenueView
          venue={activeVenue}
          dishes={dishes[activeVenue.id] || []}
          search={search}
          setSearch={setSearch}
          user={user}
          onBack={() => { setView('home'); setSearch(''); }}
          onSelectDish={(d) => { setActiveDish(d); setView('dish'); }}
          onAdd={() => { setEditingDish(null); setView('add'); }}
        />
      )}

      {view === 'dish' && activeDish && (
        <DishView
          dish={activeDish}
          venue={VENUES.find(v => v.id === activeDish.venue)}
          user={user}
          onBack={() => setView('venue')}
          onEdit={() => { setEditingDish(activeDish); setView('add'); }}
          onDelete={async () => {
            if (confirm('¿Eliminar este plato?')) {
              await deleteDish(activeDish);
              setView('venue');
            }
          }}
        />
      )}

      {view === 'add' && activeVenue && (
        <AddView
          venue={activeVenue}
          existing={editingDish}
          onBack={() => { setEditingDish(null); setView(editingDish ? 'dish' : 'venue'); }}
          onSave={async (dish) => {
            const ok = await saveDish(dish);
            if (ok) {
              setEditingDish(null);
              setActiveDish(dish);
              setView('dish');
            }
          }}
        />
      )}
    </div>
  );
}

function LoginModal({ onClose, onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setError(error.message);
    else onSuccess();
  };

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} style={styles.modalClose}><X size={20} /></button>
        <h2 style={styles.modalTitle}>Acceso editor</h2>
        <p style={styles.modalDesc}>Inicia sesión para añadir o editar platos.</p>
        <form onSubmit={handleLogin}>
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              style={styles.input} required autoFocus />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Contraseña</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              style={styles.input} required />
          </div>
          {error && <div style={styles.errorBox}>{error}</div>}
          <button type="submit" style={styles.loginBtn} disabled={loading}>
            {loading ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}

function HomeView({ dishes, user, onSelectVenue, onLogin, onLogout }) {
  return (
    <div style={styles.screen}>
      <header style={styles.homeHeader}>
        <div style={styles.homeTopRow}>
          <div style={styles.eyebrow}>RECETARIO</div>
          {user ? (
            <button onClick={onLogout} style={styles.topAuthBtn}>
              <LogOut size={16} /> Salir
            </button>
          ) : (
            <button onClick={onLogin} style={styles.topAuthBtn}>
              <LogIn size={16} /> Editor
            </button>
          )}
        </div>
        <h1 style={styles.homeTitle}>Tus puntos<br/>de venta</h1>
        {user && (
          <div style={styles.editorBadge}>
            <span style={styles.editorDot} /> Modo editor activo
          </div>
        )}
      </header>

      <div style={styles.venueGrid}>
        {VENUES.map((v, i) => {
          const count = (dishes[v.id] || []).length;
          return (
            <button key={v.id} onClick={() => onSelectVenue(v)}
              style={{ ...styles.venueCard, animationDelay: `${i * 60}ms` }}
              className="venue-card">
              <div style={{ ...styles.venueAccent, background: v.accent }} />
              <div style={styles.venueCardContent}>
                <div style={styles.venueName}>{v.name}</div>
                <div style={styles.venueCount}>
                  {count} {count === 1 ? 'plato' : 'platos'}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VenueView({ venue, dishes, search, setSearch, user, onBack, onSelectDish, onAdd }) {
  const filtered = dishes.filter(d => d.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={styles.screen}>
      <header style={styles.venueHeader}>
        <button onClick={onBack} style={styles.iconBtn} className="icon-btn">
          <ArrowLeft size={22} />
        </button>
        <div style={{ ...styles.venueHeaderAccent, background: venue.accent }} />
        <h1 style={styles.venueTitle}>{venue.name}</h1>
      </header>

      <div style={styles.searchWrap}>
        <Search size={18} style={styles.searchIcon} />
        <input type="text" placeholder="Buscar plato…" value={search}
          onChange={(e) => setSearch(e.target.value)} style={styles.searchInput} />
      </div>

      {dishes.length === 0 ? (
        <EmptyState venue={venue} onAdd={onAdd} canEdit={!!user} />
      ) : filtered.length === 0 ? (
        <div style={styles.noResults}>Sin resultados para "{search}"</div>
      ) : (
        <div style={styles.dishList}>
          {filtered.map((dish, i) => (
            <button key={dish.id} onClick={() => onSelectDish(dish)}
              style={{ ...styles.dishCard, animationDelay: `${i * 40}ms` }}
              className="dish-card">
              {dish.photo ? (
                <img src={dish.photo} alt={dish.name} style={styles.dishThumb} />
              ) : (
                <div style={{ ...styles.dishThumbEmpty, background: `${venue.accent}15` }}>
                  <ChefHat size={26} style={{ color: venue.accent, opacity: 0.6 }} />
                </div>
              )}
              <div style={styles.dishCardContent}>
                <div style={styles.dishName}>{dish.name}</div>
                {dish.description && <div style={styles.dishDesc}>{dish.description}</div>}
              </div>
            </button>
          ))}
        </div>
      )}

      {user && (
        <button onClick={onAdd} style={{ ...styles.fab, background: venue.accent }}
          className="fab" aria-label="Añadir plato">
          <Plus size={26} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}

function EmptyState({ venue, onAdd, canEdit }) {
  return (
    <div style={styles.empty}>
      <div style={{ ...styles.emptyIcon, background: `${venue.accent}15` }}>
        <ChefHat size={36} style={{ color: venue.accent }} />
      </div>
      <div style={styles.emptyTitle}>Sin platos aún</div>
      <div style={styles.emptyDesc}>
        {canEdit ? `Añade tu primer plato a ${venue.name}` : 'Aún no hay platos en este punto'}
      </div>
      {canEdit && (
        <button onClick={onAdd} style={{ ...styles.emptyBtn, background: venue.accent }}>
          <Plus size={18} /> Añadir plato
        </button>
      )}
    </div>
  );
}

function DishView({ dish, venue, user, onBack, onEdit, onDelete }) {
  return (
    <div style={styles.screen}>
      <div style={styles.dishHero}>
        {dish.photo ? (
          <img src={dish.photo} alt={dish.name} style={styles.dishHeroImg} />
        ) : (
          <div style={{ ...styles.dishHeroEmpty, background: `${venue?.accent}25` }}>
            <ChefHat size={48} style={{ color: venue?.accent }} />
          </div>
        )}
        <div style={styles.dishHeroGradient} />
        <button onClick={onBack} style={styles.heroBackBtn} className="icon-btn">
          <ArrowLeft size={22} />
        </button>
        {user && (
          <div style={styles.heroActions}>
            <button onClick={onEdit} style={styles.heroEditBtn} className="icon-btn">
              <Edit2 size={18} />
            </button>
            <button onClick={onDelete} style={styles.heroDeleteBtn} className="icon-btn">
              <Trash2 size={20} />
            </button>
          </div>
        )}
      </div>
      <div style={styles.dishBody}>
        <div style={{ ...styles.venueBadge, color: venue?.accent, borderColor: `${venue?.accent}40` }}>
          {venue?.name}
        </div>
        <h1 style={styles.dishDetailTitle}>{dish.name}</h1>
        {dish.description && <p style={styles.dishDetailDesc}>{dish.description}</p>}
        {dish.ingredients && (
          <section style={styles.section}>
            <h2 style={styles.sectionTitle}>Ingredientes</h2>
            <div style={styles.sectionBody}>{dish.ingredients}</div>
          </section>
        )}
        {dish.steps && (
          <section style={styles.section}>
            <h2 style={styles.sectionTitle}>Elaboración</h2>
            <div style={styles.sectionBody}>{dish.steps}</div>
          </section>
        )}
        {dish.notes && (
          <section style={styles.section}>
            <h2 style={styles.sectionTitle}>Notas</h2>
            <div style={styles.sectionBody}>{dish.notes}</div>
          </section>
        )}
      </div>
    </div>
  );
}

function AddView({ venue, existing, onBack, onSave }) {
  const [name, setName] = useState(existing?.name || '');
  const [description, setDescription] = useState(existing?.description || '');
  const [ingredients, setIngredients] = useState(existing?.ingredients || '');
  const [steps, setSteps] = useState(existing?.steps || '');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [photo, setPhoto] = useState(existing?.photo || null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1000;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = (h * maxDim) / w; w = maxDim; }
          else { w = (w * maxDim) / h; h = maxDim; }
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        setPhoto(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!name.trim()) { alert('Pon un nombre al plato'); return; }
    setSaving(true);
    await onSave({
      id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      venue: venue.id,
      name: name.trim(),
      description: description.trim(),
      ingredients: ingredients.trim(),
      steps: steps.trim(),
      notes: notes.trim(),
      photo,
    });
    setSaving(false);
  };

  return (
    <div style={styles.screen}>
      <header style={styles.addHeader}>
        <button onClick={onBack} style={styles.iconBtn} className="icon-btn">
          <X size={22} />
        </button>
        <div style={styles.addHeaderTitle}>{existing ? 'Editar plato' : 'Nuevo plato'}</div>
        <button onClick={handleSave}
          style={{ ...styles.saveBtn, background: venue.accent, opacity: saving ? 0.6 : 1 }}
          disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </header>

      <div style={styles.form}>
        <button onClick={() => fileRef.current?.click()}
          style={{ ...styles.photoUpload, background: photo ? `url(${photo}) center/cover` : '#f4f3ef' }}>
          {!photo && (
            <>
              <Camera size={28} style={{ color: '#999' }} />
              <div style={styles.photoUploadText}>Añadir foto</div>
            </>
          )}
          {photo && <div style={styles.photoChange}>Cambiar foto</div>}
        </button>
        <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} style={{ display: 'none' }} />

        <div style={styles.field}>
          <label style={styles.label}>Nombre del plato</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Tartar de atún rojo" style={styles.input} />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Descripción corta</label>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Aguacate, soja, sésamo, lima" style={styles.input} />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Ingredientes</label>
          <textarea value={ingredients} onChange={(e) => setIngredients(e.target.value)}
            placeholder="200g atún rojo&#10;1 aguacate&#10;..."
            style={{ ...styles.input, ...styles.textarea }} rows={6} />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Elaboración</label>
          <textarea value={steps} onChange={(e) => setSteps(e.target.value)}
            placeholder="1. Cortar el atún en dados…"
            style={{ ...styles.input, ...styles.textarea }} rows={8} />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Notas (opcional)</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Alérgenos, emplatado…"
            style={{ ...styles.input, ...styles.textarea }} rows={3} />
        </div>
        <div style={{ height: 40 }} />
      </div>
    </div>
  );
}

const globalCSS = `
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap');
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; }
  @keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
  .venue-card, .dish-card { animation: fadeUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) backwards; }
  .venue-card:active { transform: scale(0.98); }
  .dish-card:active { transform: scale(0.98); background: #f9f8f5 !important; }
  .icon-btn:active { transform: scale(0.92); opacity: 0.7; }
  .fab:active { transform: scale(0.92); }
  input:focus, textarea:focus { outline: none; border-color: #1a1a1a !important; }
  textarea { font-family: inherit; resize: vertical; }
`;

const styles = {
  app: { fontFamily: "'Inter', -apple-system, sans-serif", background: '#faf9f6', minHeight: '100vh', color: '#1a1a1a', maxWidth: 480, margin: '0 auto', position: 'relative' },
  loadingScreen: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: 16, background: '#faf9f6', fontFamily: "'Inter', sans-serif" },
  loadingText: { fontSize: 14, color: '#666', letterSpacing: '0.02em' },
  screen: { paddingBottom: 100, minHeight: '100vh' },
  homeHeader: { padding: '32px 24px 28px' },
  homeTopRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  eyebrow: { fontSize: 11, fontWeight: 600, letterSpacing: '0.18em', color: '#999' },
  topAuthBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid #ebe9e2', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, color: '#666', cursor: 'pointer', fontFamily: 'inherit' },
  homeTitle: { fontFamily: "'Fraunces', serif", fontSize: 44, lineHeight: 1.05, fontWeight: 500, margin: 0, letterSpacing: '-0.02em' },
  editorBadge: { display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 16, fontSize: 12, color: '#059669', fontWeight: 500 },
  editorDot: { width: 8, height: 8, borderRadius: '50%', background: '#059669', animation: 'pulse 2s ease-in-out infinite' },
  venueGrid: { padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 14 },
  venueCard: { display: 'flex', alignItems: 'stretch', background: '#fff', border: '1px solid #ebe9e2', borderRadius: 18, padding: 0, overflow: 'hidden', cursor: 'pointer', textAlign: 'left', transition: 'transform 0.15s, box-shadow 0.15s', boxShadow: '0 1px 2px rgba(0,0,0,0.02)', fontFamily: 'inherit' },
  venueAccent: { width: 6, flexShrink: 0 },
  venueCardContent: { padding: '22px 22px', flex: 1 },
  venueName: { fontFamily: "'Fraunces', serif", fontSize: 22, fontWeight: 500, letterSpacing: '-0.01em', marginBottom: 4 },
  venueCount: { fontSize: 13, color: '#888' },
  venueHeader: { display: 'flex', alignItems: 'center', padding: '20px 20px 24px', gap: 14 },
  venueHeaderAccent: { width: 4, height: 28, borderRadius: 2 },
  venueTitle: { fontFamily: "'Fraunces', serif", fontSize: 28, fontWeight: 500, letterSpacing: '-0.01em', margin: 0, flex: 1 },
  iconBtn: { background: 'transparent', border: 'none', width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#1a1a1a', borderRadius: 12, padding: 0, transition: 'transform 0.15s, opacity 0.15s' },
  searchWrap: { position: 'relative', margin: '0 20px 18px' },
  searchIcon: { position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#999', pointerEvents: 'none' },
  searchInput: { width: '100%', padding: '13px 14px 13px 42px', border: '1px solid #ebe9e2', borderRadius: 12, fontSize: 15, background: '#fff', fontFamily: 'inherit', color: '#1a1a1a', transition: 'border-color 0.15s' },
  dishList: { padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 12 },
  dishCard: { display: 'flex', gap: 14, padding: 12, background: '#fff', border: '1px solid #ebe9e2', borderRadius: 14, cursor: 'pointer', textAlign: 'left', transition: 'transform 0.15s, background 0.15s', fontFamily: 'inherit', color: 'inherit' },
  dishThumb: { width: 72, height: 72, objectFit: 'cover', borderRadius: 10, flexShrink: 0 },
  dishThumbEmpty: { width: 72, height: 72, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dishCardContent: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 },
  dishName: { fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 500, letterSpacing: '-0.01em', marginBottom: 4 },
  dishDesc: { fontSize: 13, color: '#888', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' },
  empty: { padding: '60px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' },
  emptyIcon: { width: 80, height: 80, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontFamily: "'Fraunces', serif", fontSize: 22, fontWeight: 500, marginBottom: 6 },
  emptyDesc: { fontSize: 14, color: '#888', marginBottom: 28 },
  emptyBtn: { display: 'inline-flex', alignItems: 'center', gap: 8, color: '#fff', border: 'none', padding: '12px 22px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
  noResults: { padding: '40px 24px', textAlign: 'center', color: '#888', fontSize: 14 },
  fab: { position: 'fixed', bottom: 28, right: 'max(28px, calc(50vw - 240px + 28px))', width: 60, height: 60, borderRadius: '50%', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', transition: 'transform 0.15s', zIndex: 10 },
  dishHero: { position: 'relative', width: '100%', aspectRatio: '4 / 3', overflow: 'hidden' },
  dishHeroImg: { width: '100%', height: '100%', objectFit: 'cover' },
  dishHeroEmpty: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dishHeroGradient: { position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.1) 100%)', pointerEvents: 'none' },
  heroBackBtn: { position: 'absolute', top: 16, left: 16, background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', border: 'none', width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#1a1a1a' },
  heroActions: { position: 'absolute', top: 16, right: 16, display: 'flex', gap: 8 },
  heroEditBtn: { background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', border: 'none', width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#1a1a1a' },
  heroDeleteBtn: { background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', border: 'none', width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#c0392b' },
  dishBody: { padding: '24px 24px 40px' },
  venueBadge: { display: 'inline-block', fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '5px 11px', border: '1px solid', borderRadius: 999, marginBottom: 14 },
  dishDetailTitle: { fontFamily: "'Fraunces', serif", fontSize: 32, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.15, margin: '0 0 12px' },
  dishDetailDesc: { fontSize: 16, color: '#666', lineHeight: 1.5, margin: '0 0 28px' },
  section: { marginTop: 26, paddingTop: 24, borderTop: '1px solid #ebe9e2' },
  sectionTitle: { fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 600, margin: '0 0 12px', letterSpacing: '-0.01em' },
  sectionBody: { fontSize: 15, lineHeight: 1.6, color: '#333', whiteSpace: 'pre-wrap' },
  addHeader: { display: 'flex', alignItems: 'center', padding: '16px 16px 20px', gap: 12, background: '#faf9f6', position: 'sticky', top: 0, zIndex: 5, borderBottom: '1px solid #ebe9e2' },
  addHeaderTitle: { fontFamily: "'Fraunces', serif", fontSize: 20, fontWeight: 500, flex: 1 },
  saveBtn: { color: '#fff', border: 'none', padding: '9px 18px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
  form: { padding: '20px 20px 40px' },
  photoUpload: { width: '100%', aspectRatio: '4 / 3', border: '1.5px dashed #cfccc1', borderRadius: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer', marginBottom: 24, fontFamily: 'inherit', color: '#888', fontSize: 14, position: 'relative', overflow: 'hidden' },
  photoUploadText: { fontSize: 14, color: '#999' },
  photoChange: { position: 'absolute', bottom: 12, right: 12, background: 'rgba(0,0,0,0.7)', color: '#fff', padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500 },
  field: { marginBottom: 18 },
  label: { display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#666', marginBottom: 8 },
  input: { width: '100%', padding: '13px 14px', border: '1px solid #ebe9e2', borderRadius: 11, fontSize: 15, background: '#fff', fontFamily: 'inherit', color: '#1a1a1a', transition: 'border-color 0.15s' },
  textarea: { minHeight: 80, lineHeight: 1.5 },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 20, animation: 'fadeIn 0.2s ease' },
  modal: { background: '#fff', borderRadius: 18, padding: '32px 26px 26px', width: '100%', maxWidth: 380, position: 'relative' },
  modalClose: { position: 'absolute', top: 14, right: 14, background: 'transparent', border: 'none', cursor: 'pointer', color: '#999', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  modalTitle: { fontFamily: "'Fraunces', serif", fontSize: 24, fontWeight: 500, margin: '0 0 8px' },
  modalDesc: { fontSize: 14, color: '#888', margin: '0 0 24px' },
  errorBox: { background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: 10, fontSize: 13, marginBottom: 16 },
  loginBtn: { width: '100%', background: '#1a1a1a', color: '#fff', border: 'none', padding: '13px', borderRadius: 11, fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
};
