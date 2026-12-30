const EQUIPMENT_LABELS = {
  projector: '📽️ Projektor',
  whiteboard: '📝 Tablica',
  'video-conf': '🎥 Wideokonf.',
  coffee: '☕ Kawa',
};

const START_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const END_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const state = {
  allRooms: [],
  highlightedRoomId: '',
  selectedSlotKey: '',
  logs: [],
};

// DOM references
const fpBanner = document.getElementById('fp-banner');
const fpBannerBadge = document.getElementById('fp-banner-badge');
const fpBannerTitle = document.getElementById('fp-banner-title');
const fpBannerMessage = document.getElementById('fp-banner-message');
const fpBannerMeta = document.getElementById('fp-banner-meta');
const fpLogList = document.getElementById('fp-log');
const clearLogBtn = document.getElementById('clear-log-btn');

const filterForm = document.getElementById('filter-form');
const filterDate = document.getElementById('filter-date');
const filterMinCapacity = document.getElementById('filter-min-capacity');
const filterEquipment = document.getElementById('filter-equipment');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const roomsContainer = document.getElementById('rooms-container');

const bookingForm = document.getElementById('booking-form');
const bookingRoom = document.getElementById('booking-room');
const bookingGuest = document.getElementById('booking-guest');
const bookingDate = document.getElementById('booking-date');
const bookingStart = document.getElementById('booking-start');
const bookingEnd = document.getElementById('booking-end');
const bookingAttendees = document.getElementById('booking-attendees');
const bookingEquipment = document.getElementById('booking-equipment');
const bookingNotes = document.getElementById('booking-notes');
const suggestBtn = document.getElementById('suggest-btn');
const suggestionResult = document.getElementById('suggestion-result');

const lookupForm = document.getElementById('lookup-form');
const lookupId = document.getElementById('lookup-id');
const lookupResult = document.getElementById('lookup-result');
const reservationsTbody = document.getElementById('reservations-tbody');
const reservationsEmpty = document.getElementById('reservations-empty');

const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;

const updateInspector = ({ fpType, status, endpoint, title, message }) => {
  const variant = String(fpType).toLowerCase();
  fpBanner.className = `fp-banner fp-${variant}`;
  fpBannerBadge.textContent = fpType;
  fpBannerTitle.textContent = title;
  fpBannerMessage.textContent = message;
  fpBannerMeta.textContent = `HTTP ${status} · ${endpoint}`;

  const time = new Date().toLocaleTimeString('pl-PL', { hour12: false });
  state.logs = [{ fpType, status, endpoint, message, time }, ...state.logs].slice(0, 8);
  renderLog();
};

const renderLog = () => {
  fpLogList.textContent = '';
  state.logs.forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'fp-log-item';

    const tag = document.createElement('span');
    tag.className = `fp-log-tag tag-${entry.fpType.toLowerCase()}`;
    tag.textContent = entry.fpType;

    const ep = document.createElement('span');
    ep.className = 'fp-log-endpoint';
    ep.textContent = `${entry.status} ${entry.endpoint}`;

    const msg = document.createElement('span');
    msg.className = 'fp-log-msg';
    msg.textContent = entry.message;

    const time = document.createElement('span');
    time.className = 'fp-log-time';
    time.textContent = entry.time;

    li.append(tag, ep, msg, time);
    fpLogList.appendChild(li);
  });
};

const apiRequest = async (url, options = {}) => {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
    ...options,
  });
  const payload = await response.json();
  return { status: response.status, payload };
};

const populateHourSelects = () => {
  START_HOURS.forEach((hour) => {
    const opt = document.createElement('option');
    opt.value = String(hour);
    opt.textContent = formatHour(hour);
    bookingStart.appendChild(opt);
  });

  END_HOURS.forEach((hour) => {
    const opt = document.createElement('option');
    opt.value = String(hour);
    opt.textContent = formatHour(hour);
    bookingEnd.appendChild(opt);
  });

  bookingStart.value = '10';
  bookingEnd.value = '12';
};

const populateRoomSelect = (rooms) => {
  const prevValue = bookingRoom.value;
  bookingRoom.textContent = '';
  rooms.forEach((room) => {
    const opt = document.createElement('option');
    opt.value = room.id;
    opt.textContent = `${room.name} (maks. ${room.capacity} os., p. ${room.floor})`;
    bookingRoom.appendChild(opt);
  });
  if (prevValue && rooms.some((r) => r.id === prevValue)) {
    bookingRoom.value = prevValue;
  }
};

const renderRoomsAndSlots = (roomSlotEntries) => {
  roomsContainer.textContent = '';

  if (roomSlotEntries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'Żadna sala nie spełnia podanych kryteriów filtrowania.';
    roomsContainer.appendChild(empty);
    return;
  }

  roomSlotEntries.forEach(({ room, date, slots }) => {
    const card = document.createElement('article');
    card.className = 'room-card';
    if (state.highlightedRoomId === room.id) {
      card.classList.add('is-highlighted');
    }

    const top = document.createElement('div');
    top.className = 'room-top';

    const info = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'room-title';
    title.textContent = room.name;

    const meta = document.createElement('div');
    meta.className = 'room-meta';
    meta.textContent = `Piętro ${room.floor} · Pojemność: ${room.capacity} os. · ID: ${room.id}`;
    info.append(title, meta);

    const eqWrap = document.createElement('div');
    eqWrap.className = 'equipment-tags';
    room.equipment.forEach((eq) => {
      const badge = document.createElement('span');
      badge.className = 'eq-tag';
      badge.textContent = EQUIPMENT_LABELS[eq] ?? eq;
      eqWrap.appendChild(badge);
    });

    top.append(info, eqWrap);

    const slotsGrid = document.createElement('div');
    slotsGrid.className = 'slots-grid';

    slots.forEach((slot) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `slot-btn ${slot.status}`;
      const slotKey = `${room.id}|${date}|${slot.startHour}`;
      if (state.selectedSlotKey === slotKey) {
        btn.classList.add('selected');
      }

      const hourLabel = document.createElement('span');
      hourLabel.textContent = formatHour(slot.startHour);

      const sub = document.createElement('span');
      sub.className = 'slot-sub';
      sub.textContent = slot.status === 'booked' ? 'Zajęte' : 'Wolne';

      btn.append(hourLabel, sub);

      if (slot.status === 'booked') {
        btn.disabled = true;
        btn.title = `${slot.label} — Zajęte: ${slot.guestName ?? ''} (${slot.reservationId ?? ''})`;
      } else {
        btn.title = `${slot.label} — Kliknij, aby zarezerwować`;
        btn.addEventListener('click', () => {
          bookingRoom.value = room.id;
          bookingDate.value = date;
          bookingStart.value = String(slot.startHour);
          bookingEnd.value = String(Math.min(slot.startHour + 1, 18));
          state.highlightedRoomId = room.id;
          state.selectedSlotKey = slotKey;
          renderRoomsAndSlots(roomSlotEntries);
          bookingGuest.focus();
        });
      }

      slotsGrid.appendChild(btn);
    });

    card.append(top, slotsGrid);
    roomsContainer.appendChild(card);
  });
};

const loadAllRoomsForSelect = async () => {
  const { payload } = await apiRequest('/api/rooms');
  if (payload.ok && Array.isArray(payload.data)) {
    state.allRooms = payload.data;
    populateRoomSelect(payload.data);
  }
};

const loadFilteredRoomsAndSlots = async (logToInspector = false) => {
  const params = new URLSearchParams();
  if (filterMinCapacity.value.trim()) {
    params.set('minCapacity', filterMinCapacity.value.trim());
  }
  if (filterEquipment.value) {
    params.set('equipment', filterEquipment.value);
  }
  const query = params.toString();
  const roomsUrl = query ? `/api/rooms?${query}` : '/api/rooms';

  const { status, payload } = await apiRequest(roomsUrl);
  if (!payload.ok) {
    updateInspector({
      fpType: payload.fpType,
      status,
      endpoint: `GET ${roomsUrl}`,
      title: `Błąd walidacji (${payload.error.code})`,
      message: payload.error.message,
    });
    return;
  }

  const rooms = payload.data;
  const date = filterDate.value || getLocalTodayISO();
  const slotResponses = await Promise.all(
    rooms.map((room) => apiRequest(`/api/rooms/${encodeURIComponent(room.id)}/slots?date=${encodeURIComponent(date)}`))
  );

  const entries = slotResponses
    .filter((res) => res.payload.ok)
    .map((res) => res.payload.data);

  renderRoomsAndSlots(entries);

  if (logToInspector) {
    updateInspector({
      fpType: payload.fpType,
      status,
      endpoint: `GET ${roomsUrl}`,
      title: `Załadowano ${rooms.length} sal(e) na dzień ${date}`,
      message:
        rooms.length > 0
          ? `Sloty 08:00–18:00 wygenerowane przez map().`
          : 'Żadna sala nie pasuje do wybranych filtrów.',
    });
  }
};

const renderReservations = (reservations) => {
  reservationsTbody.textContent = '';

  if (reservations.length === 0) {
    reservationsEmpty.classList.remove('hidden');
    return;
  }
  reservationsEmpty.classList.add('hidden');

  reservations.forEach((res) => {
    const tr = document.createElement('tr');

    const idTd = document.createElement('td');
    const idBtn = document.createElement('button');
    idBtn.type = 'button';
    idBtn.className = 'mono-id';
    idBtn.title = 'Kliknij, aby wyszukać to ID';
    idBtn.textContent = res.id;
    idBtn.addEventListener('click', () => {
      lookupId.value = res.id;
      runLookup(res.id);
    });
    idTd.appendChild(idBtn);

    const roomTd = document.createElement('td');
    roomTd.textContent = res.roomName;

    const dateTd = document.createElement('td');
    dateTd.textContent = res.date;

    const rangeTd = document.createElement('td');
    rangeTd.textContent = res.timeRange;

    const durTd = document.createElement('td');
    durTd.textContent = `${res.durationHours} h`;

    const guestTd = document.createElement('td');
    guestTd.textContent = res.guestName;

    const attTd = document.createElement('td');
    attTd.textContent = String(res.attendees);

    const notesTd = document.createElement('td');
    notesTd.textContent = res.notes || '—';

    const actionTd = document.createElement('td');
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-danger btn-sm';
    cancelBtn.textContent = 'Anuluj';
    cancelBtn.addEventListener('click', () => handleCancelReservation(res.id));
    actionTd.appendChild(cancelBtn);

    tr.append(idTd, roomTd, dateTd, rangeTd, durTd, guestTd, attTd, notesTd, actionTd);
    reservationsTbody.appendChild(tr);
  });
};

const loadReservations = async () => {
  const { payload } = await apiRequest('/api/reservations');
  if (payload.ok) {
    renderReservations(payload.data);
  }
};

const handleCancelReservation = async (id) => {
  const endpoint = `DELETE /api/reservations/${id}`;
  const { status, payload } = await apiRequest(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (payload.ok) {
    updateInspector({
      fpType: payload.fpType,
      status,
      endpoint,
      title: `Anulowano rezerwację ${payload.data.id}`,
      message: `${payload.data.roomName}, ${payload.data.date} (${payload.data.timeRange}) — stan zaktualizowany niemutowalnie.`,
    });
    lookupResult.classList.add('hidden');
    await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(false)]);
  } else {
    updateInspector({
      fpType: payload.fpType,
      status,
      endpoint,
      title: `Błąd anulowania (${payload.error.code})`,
      message: payload.error.message,
    });
  }
};

const runLookup = async (rawId) => {
  const id = rawId.trim();
  if (!id) {
    lookupResult.className = 'lookup-result lookup-none';
    lookupResult.textContent = 'Podaj identyfikator rezerwacji (np. res-101).';
    lookupResult.classList.remove('hidden');
    return;
  }

  const endpoint = `GET /api/reservations/${id}`;
  const { status, payload } = await apiRequest(`/api/reservations/${encodeURIComponent(id)}`);

  if (payload.fpType === 'Some') {
    const r = payload.data;
    lookupResult.className = 'lookup-result lookup-some';
    lookupResult.textContent = `Some(${r.id}): ${r.roomName} · ${r.date} ${r.timeRange} (${r.durationHours} h) · ${r.guestName}, ${r.attendees} os.${r.notes ? ` · Notatka: ${r.notes}` : ''}`;
    updateInspector({
      fpType: 'Some',
      status,
      endpoint,
      title: `Znaleziono rezerwację ${r.id}`,
      message: `${r.roomName}, ${r.date} ${r.timeRange} (${r.guestName}).`,
    });
  } else {
    lookupResult.className = 'lookup-result lookup-none';
    lookupResult.textContent = `None: ${payload.error?.message ?? 'Brak rezerwacji o podanym ID.'}`;
    updateInspector({
      fpType: 'None',
      status,
      endpoint,
      title: 'Brak wyniku wyszukiwania (Maybe = None)',
      message: payload.error?.message ?? `Nie znaleziono rezerwacji "${id}".`,
    });
  }
  lookupResult.classList.remove('hidden');
};

const showSuggestionCallout = (variant, text) => {
  suggestionResult.className = `inline-callout callout-${variant}`;
  suggestionResult.textContent = text;
  suggestionResult.classList.remove('hidden');
};

// Event listeners
filterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (filterDate.value) {
    bookingDate.value = filterDate.value;
  }
  await loadFilteredRoomsAndSlots(true);
});

resetFiltersBtn.addEventListener('click', async () => {
  filterDate.value = getLocalTodayISO();
  filterMinCapacity.value = '';
  filterEquipment.value = '';
  state.highlightedRoomId = '';
  state.selectedSlotKey = '';
  await loadFilteredRoomsAndSlots(true);
});

suggestBtn.addEventListener('click', async () => {
  const body = {
    date: bookingDate.value,
    startHour: Number(bookingStart.value),
    endHour: Number(bookingEnd.value),
    attendees: Number(bookingAttendees.value),
    equipment: bookingEquipment.value,
  };

  const endpoint = 'POST /api/reservations/suggest';
  const { status, payload } = await apiRequest('/api/reservations/suggest', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (payload.fpType === 'Some') {
    const room = payload.data;
    bookingRoom.value = room.id;
    state.highlightedRoomId = room.id;
    filterDate.value = body.date;
    showSuggestionCallout(
      'some',
      `Some: Najlepiej dopasowana sala to ${room.name} (pojemność ${room.capacity} os., piętro ${room.floor}). Została automatycznie wybrana.`
    );
    updateInspector({
      fpType: 'Some',
      status,
      endpoint,
      title: `Zasugerowano salę: ${room.name}`,
      message: `Najmniejsza wolna sala spełniająca wymagania (${body.attendees} os., ${formatHour(body.startHour)}–${formatHour(body.endHour)}).`,
    });
    await loadFilteredRoomsAndSlots(false);
  } else if (payload.fpType === 'None') {
    state.highlightedRoomId = '';
    showSuggestionCallout('none', `None: ${payload.message}`);
    updateInspector({
      fpType: 'None',
      status,
      endpoint,
      title: 'Brak pasującej sali (Maybe = None)',
      message: payload.message,
    });
  } else {
    showSuggestionCallout('left', `Left (${payload.error.code}): ${payload.error.message}`);
    updateInspector({
      fpType: 'Left',
      status,
      endpoint,
      title: `Błąd kryteriów (${payload.error.code})`,
      message: payload.error.message,
    });
  }
});

bookingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  suggestionResult.classList.add('hidden');

  const body = {
    roomId: bookingRoom.value,
    guestName: bookingGuest.value,
    date: bookingDate.value,
    startHour: Number(bookingStart.value),
    endHour: Number(bookingEnd.value),
    attendees: Number(bookingAttendees.value),
    notes: bookingNotes.value,
  };

  const endpoint = 'POST /api/reservations';
  const { status, payload } = await apiRequest('/api/reservations', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (payload.fpType === 'Right') {
    const r = payload.data;
    state.highlightedRoomId = r.roomId;
    state.selectedSlotKey = '';
    filterDate.value = r.date;
    bookingGuest.value = '';
    bookingNotes.value = '';
    updateInspector({
      fpType: 'Right',
      status,
      endpoint,
      title: `Utworzono rezerwację ${r.id}`,
      message: `${r.roomName}, ${r.date} (${r.timeRange}) dla ${r.guestName} (${r.attendees} os.).`,
    });
    await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(false)]);
  } else {
    updateInspector({
      fpType: 'Left',
      status,
      endpoint,
      title: `Odrzucono rezerwację (${payload.error.code})`,
      message: payload.error.message,
    });
  }
});

lookupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  await runLookup(lookupId.value);
});

clearLogBtn.addEventListener('click', () => {
  state.logs = [];
  renderLog();
});

// Initialize app
const init = async () => {
  const today = getLocalTodayISO();
  filterDate.value = today;
  bookingDate.value = today;
  populateHourSelects();
  await loadAllRoomsForSelect();
  await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(true)]);
};

init();
