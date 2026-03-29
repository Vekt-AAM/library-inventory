'use strict';

// ── Constants ────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'library_v1';
const STATUS_CYCLE = { unread: 'reading', reading: 'read', read: 'unread' };
const STATUS_LABELS = { unread: 'Unread', reading: 'Reading', read: 'Read' };

// Cover placeholder gradients keyed by first letter
const COVER_GRADIENTS = [
  ['#3b1f6e','#7c6af7'], ['#1a3a5c','#60a5fa'], ['#1a4a35','#4ade80'],
  ['#4a2820','#f87171'], ['#3d2e10','#fbbf24'], ['#2a1a40','#c084fc'],
  ['#1a3a3a','#34d399'], ['#3a2a1a','#fb923c'], ['#2a1a2a','#e879f9'],
];

// ── State ────────────────────────────────────────────────────────────────────
let library = [];
let formRating = 0;

// ── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadLibrary();
  bindEvents();
  renderAll();
});

// ── Storage ──────────────────────────────────────────────────────────────────
function loadLibrary() {
  try {
    library = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    library = [];
  }
}

function saveLibrary() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
}

// ── Event Binding ────────────────────────────────────────────────────────────
function bindEvents() {
  // Header
  document.getElementById('add-btn').addEventListener('click', openAddModal);
  document.getElementById('empty-add-btn').addEventListener('click', openAddModal);
  document.getElementById('export-btn').addEventListener('click', exportCSV);

  // Filters
  document.getElementById('search').addEventListener('input', handleSearch);
  document.getElementById('search-clear').addEventListener('click', clearSearch);
  document.getElementById('filter-genre').addEventListener('change', renderAll);
  document.getElementById('filter-status').addEventListener('change', renderAll);
  document.getElementById('filter-rating').addEventListener('change', renderAll);
  document.getElementById('sort-by').addEventListener('change', renderAll);

  // Modal
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('cancel-btn').addEventListener('click', closeModal);
  document.getElementById('save-btn').addEventListener('click', saveBook);
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });

  // ISBN
  document.getElementById('isbn-lookup-btn').addEventListener('click', () => {
    lookupISBN(document.getElementById('isbn-input').value.trim());
  });
  document.getElementById('isbn-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') lookupISBN(document.getElementById('isbn-input').value.trim());
  });

  // Cover URL live preview
  document.getElementById('form-cover').addEventListener('input', updateCoverPreview);

  // Star picker
  const picker = document.getElementById('form-rating-picker');
  picker.addEventListener('mouseover', e => {
    const s = e.target.closest('.star-pick');
    if (!s) return;
    highlightStars(+s.dataset.val);
  });
  picker.addEventListener('mouseleave', () => highlightStars(formRating));
  picker.addEventListener('click', e => {
    const s = e.target.closest('.star-pick');
    if (!s) return;
    const val = +s.dataset.val;
    formRating = (formRating === val) ? 0 : val;
    highlightStars(formRating);
    document.getElementById('clear-rating-btn').classList.toggle('hidden', formRating === 0);
  });
  document.getElementById('clear-rating-btn').addEventListener('click', () => {
    formRating = 0;
    highlightStars(0);
    document.getElementById('clear-rating-btn').classList.add('hidden');
  });

  // Keyboard shortcut: Escape to close modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
}

// ── Render All ───────────────────────────────────────────────────────────────
function renderAll() {
  updateStats();
  updateGenreFilter();
  renderBooks();
}

// ── Stats ────────────────────────────────────────────────────────────────────
function updateStats() {
  const total   = library.length;
  const read    = library.filter(b => b.status === 'read').length;
  const reading = library.filter(b => b.status === 'reading').length;
  const unread  = library.filter(b => b.status === 'unread').length;

  document.getElementById('stat-total').textContent   = total;
  document.getElementById('stat-read').textContent    = read;
  document.getElementById('stat-reading').textContent = reading;
  document.getElementById('stat-unread').textContent  = unread;
}

// ── Genre Filter ─────────────────────────────────────────────────────────────
function updateGenreFilter() {
  const genres = [...new Set(library.map(b => b.genre).filter(Boolean))].sort();
  const sel = document.getElementById('filter-genre');
  const current = sel.value;
  sel.innerHTML = '<option value="">All Genres</option>' +
    genres.map(g => `<option value="${escHtml(g)}"${g === current ? ' selected' : ''}>${escHtml(g)}</option>`).join('');
}

// ── Filter + Sort ─────────────────────────────────────────────────────────────
function getFilteredBooks() {
  const q      = document.getElementById('search').value.toLowerCase().trim();
  const genre  = document.getElementById('filter-genre').value;
  const status = document.getElementById('filter-status').value;
  const rating = document.getElementById('filter-rating').value;
  const sort   = document.getElementById('sort-by').value;

  let books = library.filter(b => {
    if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) return false;
    if (genre  && b.genre !== genre) return false;
    if (status && b.status !== status) return false;
    if (rating !== '') {
      const r = +rating;
      if (r === 0 && (b.rating || 0) !== 0) return false;
      if (r > 0  && (b.rating || 0) < r)   return false;
    }
    return true;
  });

  books.sort((a, b) => {
    switch (sort) {
      case 'title':  return a.title.localeCompare(b.title);
      case 'author': return a.author.localeCompare(b.author);
      case 'rating': return (b.rating || 0) - (a.rating || 0);
      case 'status': {
        const order = { reading: 0, unread: 1, read: 2 };
        return order[a.status] - order[b.status];
      }
      default: return b.dateAdded - a.dateAdded;
    }
  });

  return books;
}

// ── Render Books ─────────────────────────────────────────────────────────────
function renderBooks() {
  const books = getFilteredBooks();
  const grid = document.getElementById('book-grid');
  const emptyLib = document.getElementById('empty-library');
  const noResults = document.getElementById('no-results');
  const count = document.getElementById('results-count');

  grid.innerHTML = '';
  emptyLib.classList.add('hidden');
  noResults.classList.add('hidden');

  if (library.length === 0) {
    emptyLib.classList.remove('hidden');
    count.textContent = '';
    return;
  }

  if (books.length === 0) {
    noResults.classList.remove('hidden');
    count.textContent = '0 results';
    return;
  }

  count.textContent = books.length === library.length
    ? `${books.length} book${books.length !== 1 ? 's' : ''}`
    : `${books.length} of ${library.length} books`;

  books.forEach(book => {
    grid.appendChild(buildCard(book));
  });
}

// ── Build Card ────────────────────────────────────────────────────────────────
function buildCard(book) {
  const card = document.createElement('div');
  card.className = 'book-card';
  card.dataset.id = book.id;

  // Cover
  const coverDiv = document.createElement('div');
  coverDiv.className = 'card-cover';

  if (book.cover) {
    const img = document.createElement('img');
    img.src = book.cover;
    img.alt = book.title;
    img.loading = 'lazy';
    img.onerror = () => {
      img.remove();
      coverDiv.appendChild(makePlaceholder(book));
    };
    coverDiv.appendChild(img);
  } else {
    coverDiv.appendChild(makePlaceholder(book));
  }

  // Status badge
  const badge = document.createElement('span');
  badge.className = `card-status-badge badge-${book.status}`;
  badge.textContent = STATUS_LABELS[book.status];
  badge.title = `Click to mark as ${STATUS_LABELS[STATUS_CYCLE[book.status]]}`;
  badge.addEventListener('click', e => {
    e.stopPropagation();
    cycleStatus(book.id);
  });
  coverDiv.appendChild(badge);
  card.appendChild(coverDiv);

  // Body
  const body = document.createElement('div');
  body.className = 'card-body';

  const title = document.createElement('div');
  title.className = 'card-title';
  title.textContent = book.title;
  body.appendChild(title);

  const author = document.createElement('div');
  author.className = 'card-author';
  author.textContent = book.author;
  body.appendChild(author);

  if (book.genre) {
    const genre = document.createElement('div');
    genre.className = 'card-genre';
    genre.textContent = book.genre;
    body.appendChild(genre);
  }

  // Stars
  const stars = document.createElement('div');
  stars.className = 'card-stars';
  for (let i = 1; i <= 5; i++) {
    const star = document.createElement('span');
    star.className = 'card-star' + (i <= (book.rating || 0) ? ' filled' : '');
    star.textContent = '★';
    star.title = `Rate ${i} star${i !== 1 ? 's' : ''}`;
    star.addEventListener('click', e => {
      e.stopPropagation();
      const newRating = i === book.rating ? 0 : i;
      updateBookField(book.id, 'rating', newRating);
    });
    star.addEventListener('mouseenter', () => {
      stars.querySelectorAll('.card-star').forEach((s, idx) => {
        s.classList.toggle('filled', idx < i);
      });
    });
    stars.addEventListener('mouseleave', () => {
      stars.querySelectorAll('.card-star').forEach((s, idx) => {
        s.classList.toggle('filled', idx < (book.rating || 0));
      });
    });
    stars.appendChild(star);
  }
  body.appendChild(stars);

  card.appendChild(body);

  // Footer
  const footer = document.createElement('div');
  footer.className = 'card-footer';

  const actions = document.createElement('div');
  actions.className = 'card-actions';

  const editBtn = document.createElement('button');
  editBtn.className = 'btn-icon btn';
  editBtn.title = 'Edit book';
  editBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
  editBtn.addEventListener('click', e => { e.stopPropagation(); openEditModal(book.id); });

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn-icon btn';
  deleteBtn.title = 'Delete book';
  deleteBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;
  deleteBtn.addEventListener('click', e => {
    e.stopPropagation();
    showDeleteConfirm(book.id, footer, actions);
  });

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);
  footer.appendChild(actions);
  card.appendChild(footer);

  return card;
}

function makePlaceholder(book) {
  const div = document.createElement('div');
  div.className = 'card-cover-placeholder';
  const letter = (book.title || '?')[0].toUpperCase();
  const idx = letter.charCodeAt(0) % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[idx];
  div.style.background = `linear-gradient(145deg, ${c1}, ${c2})`;
  div.textContent = letter;
  const sub = document.createElement('small');
  sub.textContent = book.genre || 'Book';
  div.appendChild(sub);
  return div;
}

function showDeleteConfirm(id, footer, actionsEl) {
  actionsEl.classList.add('hidden');

  const confirm = document.createElement('div');
  confirm.className = 'card-delete-confirm';
  confirm.innerHTML = `<span>Delete?</span>`;

  const yes = document.createElement('button');
  yes.className = 'btn btn-danger';
  yes.textContent = 'Delete';
  yes.addEventListener('click', e => { e.stopPropagation(); deleteBook(id); });

  const no = document.createElement('button');
  no.className = 'btn btn-ghost';
  no.style.fontSize = '12px';
  no.style.padding = '4px 8px';
  no.textContent = 'Cancel';
  no.addEventListener('click', e => {
    e.stopPropagation();
    confirm.remove();
    actionsEl.classList.remove('hidden');
  });

  confirm.appendChild(yes);
  confirm.appendChild(no);
  footer.appendChild(confirm);
}

// ── CRUD ──────────────────────────────────────────────────────────────────────
function deleteBook(id) {
  const card = document.querySelector(`.book-card[data-id="${id}"]`);
  if (card) {
    card.classList.add('deleting');
    card.addEventListener('animationend', () => {
      library = library.filter(b => b.id !== id);
      saveLibrary();
      renderAll();
    }, { once: true });
  } else {
    library = library.filter(b => b.id !== id);
    saveLibrary();
    renderAll();
  }
  showToast('Book removed', 'error');
}

function cycleStatus(id) {
  const book = library.find(b => b.id === id);
  if (!book) return;
  book.status = STATUS_CYCLE[book.status];
  saveLibrary();
  renderAll();
  showToast(`Marked as ${STATUS_LABELS[book.status]}`);
}

function updateBookField(id, field, value) {
  const book = library.find(b => b.id === id);
  if (!book) return;
  book[field] = value;
  saveLibrary();
  renderBooks(); // re-render cards to reflect change
  updateStats();
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function openAddModal() {
  document.getElementById('modal-title').textContent = 'Add Book';
  document.getElementById('save-btn').textContent = 'Add Book';
  resetForm();
  showModal();
  setTimeout(() => document.getElementById('isbn-input').focus(), 50);
}

function openEditModal(id) {
  const book = library.find(b => b.id === id);
  if (!book) return;

  document.getElementById('modal-title').textContent = 'Edit Book';
  document.getElementById('save-btn').textContent = 'Save Changes';
  resetForm();

  document.getElementById('form-id').value      = book.id;
  document.getElementById('form-isbn').value     = book.isbn || '';
  document.getElementById('form-title').value    = book.title;
  document.getElementById('form-author').value   = book.author;
  document.getElementById('form-genre').value    = book.genre || '';
  document.getElementById('form-status').value   = book.status;
  document.getElementById('form-cover').value    = book.cover || '';
  document.getElementById('form-notes').value    = book.notes || '';
  document.getElementById('isbn-input').value    = book.isbn || '';

  formRating = book.rating || 0;
  highlightStars(formRating);
  document.getElementById('clear-rating-btn').classList.toggle('hidden', formRating === 0);
  updateCoverPreview();
  showModal();
}

function showModal() {
  document.getElementById('modal-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
  document.body.style.overflow = '';
  clearISBNMessage();
}

function resetForm() {
  document.getElementById('book-form').reset();
  document.getElementById('form-id').value   = '';
  document.getElementById('form-isbn').value = '';
  document.getElementById('isbn-input').value = '';
  formRating = 0;
  highlightStars(0);
  document.getElementById('clear-rating-btn').classList.add('hidden');
  document.getElementById('cover-img').classList.add('hidden');
  document.getElementById('cover-placeholder-text').textContent = 'No Cover';
  clearISBNMessage();
  // Remove invalid styles
  document.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
}

function saveBook() {
  const title  = document.getElementById('form-title').value.trim();
  const author = document.getElementById('form-author').value.trim();

  // Validate
  let valid = true;
  if (!title)  { document.getElementById('form-title').classList.add('invalid'); valid = false; }
  else           document.getElementById('form-title').classList.remove('invalid');
  if (!author) { document.getElementById('form-author').classList.add('invalid'); valid = false; }
  else           document.getElementById('form-author').classList.remove('invalid');
  if (!valid) { showToast('Please fill in title and author', 'error'); return; }

  const id = document.getElementById('form-id').value;
  const bookData = {
    title,
    author,
    isbn:   document.getElementById('form-isbn').value.trim()  || document.getElementById('isbn-input').value.replace(/[-\s]/g,'').trim(),
    genre:  document.getElementById('form-genre').value.trim(),
    status: document.getElementById('form-status').value,
    rating: formRating || null,
    cover:  document.getElementById('form-cover').value.trim(),
    notes:  document.getElementById('form-notes').value.trim(),
  };

  if (id) {
    // Edit existing
    const idx = library.findIndex(b => b.id === id);
    if (idx > -1) {
      library[idx] = { ...library[idx], ...bookData };
      showToast('Book updated');
    }
  } else {
    // Add new
    bookData.id = generateId();
    bookData.dateAdded = Date.now();
    library.unshift(bookData);
    showToast('Book added');
  }

  saveLibrary();
  closeModal();
  renderAll();
}

// ── ISBN Lookup ───────────────────────────────────────────────────────────────
async function lookupISBN(raw) {
  const isbn = raw.replace(/[-\s]/g, '');
  if (!isbn) { showISBNMessage('Enter an ISBN first.', 'error'); return; }
  if (!/^\d{10}(\d{3})?$/.test(isbn)) {
    showISBNMessage('ISBN must be 10 or 13 digits.', 'error');
    return;
  }

  setISBNLoading(true);
  clearISBNMessage();

  try {
    const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Network error');
    const data = await res.json();

    const key = `ISBN:${isbn}`;
    if (!data[key]) {
      showISBNMessage('No book found for this ISBN. Try filling in manually.', 'error');
      return;
    }

    const info = data[key];
    const title   = info.title || '';
    const author  = info.authors ? info.authors.map(a => a.name).join(', ') : '';
    const cover   = info.cover ? (info.cover.medium || info.cover.large || info.cover.small || '') : '';
    const subject = info.subjects ? info.subjects[0]?.name || '' : '';

    document.getElementById('form-title').value  = title;
    document.getElementById('form-author').value = author;
    document.getElementById('form-isbn').value   = isbn;
    document.getElementById('form-cover').value  = cover;

    // Auto-guess genre from first subject
    if (subject && !document.getElementById('form-genre').value) {
      document.getElementById('form-genre').value = subject.split(' -- ')[0];
    }

    updateCoverPreview();
    showISBNMessage(`✓ Found: "${title}"`, 'success');
  } catch (err) {
    showISBNMessage('Lookup failed. Check your connection and try again.', 'error');
  } finally {
    setISBNLoading(false);
  }
}

function setISBNLoading(on) {
  document.getElementById('isbn-lookup-btn').disabled = on;
  document.getElementById('isbn-btn-text').classList.toggle('hidden', on);
  document.getElementById('isbn-spinner').classList.toggle('hidden', !on);
}

function showISBNMessage(msg, type) {
  const el = document.getElementById('isbn-message');
  el.textContent = msg;
  el.className = `isbn-message ${type}`;
  el.classList.remove('hidden');
}

function clearISBNMessage() {
  document.getElementById('isbn-message').classList.add('hidden');
}

// ── Cover Preview ─────────────────────────────────────────────────────────────
function updateCoverPreview() {
  const url = document.getElementById('form-cover').value.trim();
  const img = document.getElementById('cover-img');
  const placeholder = document.getElementById('cover-placeholder-text');

  if (url) {
    img.src = url;
    img.classList.remove('hidden');
    placeholder.textContent = '';
    img.onerror = () => {
      img.classList.add('hidden');
      placeholder.textContent = 'Bad URL';
    };
    img.onload = () => { placeholder.textContent = ''; };
  } else {
    img.classList.add('hidden');
    placeholder.textContent = 'No Cover';
  }
}

// ── Star Picker ───────────────────────────────────────────────────────────────
function highlightStars(rating) {
  document.querySelectorAll('#form-rating-picker .star-pick').forEach((s, i) => {
    s.classList.toggle('active', i < rating);
  });
}

// ── Search ────────────────────────────────────────────────────────────────────
function handleSearch() {
  const val = document.getElementById('search').value;
  document.getElementById('search-clear').classList.toggle('hidden', !val);
  renderBooks();
  updateStats();
}

function clearSearch() {
  document.getElementById('search').value = '';
  document.getElementById('search-clear').classList.add('hidden');
  document.getElementById('search').focus();
  renderBooks();
}

// ── Export CSV ────────────────────────────────────────────────────────────────
function exportCSV() {
  if (library.length === 0) { showToast('Nothing to export', 'error'); return; }

  const headers = ['Title', 'Author', 'ISBN', 'Genre', 'Status', 'Rating', 'Date Added', 'Notes'];
  const rows = library.map(b => [
    b.title,
    b.author,
    b.isbn || '',
    b.genre || '',
    b.status,
    b.rating || '',
    b.dateAdded ? new Date(b.dateAdded).toLocaleDateString() : '',
    b.notes || '',
  ].map(csvEscape));

  const csv = [headers, ...rows].map(r => r.join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); // BOM for Excel
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `my-library-${dateStamp()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`Exported ${library.length} books`);
}

function csvEscape(val) {
  const s = String(val);
  return (s.includes(',') || s.includes('"') || s.includes('\n'))
    ? `"${s.replace(/"/g, '""')}"` : s;
}

// ── Toast ─────────────────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast ${type}`;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function generateId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
