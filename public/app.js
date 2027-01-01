// ============================================================================
// 1. STAŁE I CZYSTE FUNKCJE POMOCNICZE (Functional Core na FE)
// ============================================================================

const EQUIPMENT_LABELS = Object.freeze({
  projector: '📽️ Projektor',
  whiteboard: '📝 Tablica',
  'video-conf': '🎥 Wideokonf.',
  coffee: '☕ Kawa',
});

const START_HOURS = Object.freeze([8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
const END_HOURS = Object.freeze([9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
const MAX_LOG_ENTRIES = 8;

const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;

const formatDateISO = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const buildRoomsQueryUrl = ({ minCapacity, equipment }) => {
  const params = new URLSearchParams();
  if (minCapacity.trim()) {
    params.set('minCapacity', minCapacity.trim());
  }
  if (equipment) {
    params.set('equipment', equipment);
  }
  const query = params.toString();
  return query ? `/api/rooms?${query}` : '/api/rooms';
};

const createInitialState = (today) => ({
  allRooms: [],
  roomSlotEntries: [],
  reservations: [],
  highlightedRoomId: '',
  selectedSlotKey: '',
  filters: {
    date: today,
    minCapacity: '',
    equipment: '',
  },
  inspector: {
    fpType: 'IDLE',
    status: null,
    endpoint: '',
    title: 'Oczekiwanie na operację',
    message:
      'Wykonaj filtrację, sugestię sali, rezerwację lub wyszukiwanie po ID, aby zobaczyć wynik warstwy funkcyjnej.',
  },
  logs: [],
  suggestionCallout: null,
  lookupView: null,
});

// Czysta funkcja redukująca: (state, action) => nextState (bez mutacji i efektów ubocznych)
const appReducer = (state, action) => {
  switch (action.type) {
    case 'ROOMS_CATALOG_LOADED':
      return {
        ...state,
        allRooms: action.rooms,
      };

    case 'ROOM_SLOTS_LOADED':
      return {
        ...state,
        roomSlotEntries: action.entries,
      };

    case 'RESERVATIONS_LOADED':
      return {
        ...state,
        reservations: action.reservations,
      };

    case 'FILTERS_UPDATED':
      return {
        ...state,
        filters: {
          ...state.filters,
          ...action.filters,
        },
      };

    case 'FILTERS_RESET':
      return {
        ...state,
        highlightedRoomId: '',
        selectedSlotKey: '',
        filters: {
          date: action.today,
          minCapacity: '',
          equipment: '',
        },
      };

    case 'SLOT_SELECTED':
      return {
        ...state,
        highlightedRoomId: action.roomId,
        selectedSlotKey: action.slotKey,
      };

    case 'SUGGESTION_RESOLVED':
      return {
        ...state,
        highlightedRoomId: action.highlightedRoomId,
        suggestionCallout: action.callout,
        filters: action.filterDate
          ? { ...state.filters, date: action.filterDate }
          : state.filters,
      };

    case 'SUGGESTION_CLEARED':
      return {
        ...state,
        suggestionCallout: null,
      };

    case 'RESERVATION_CREATED':
      return {
        ...state,
        highlightedRoomId: action.roomId,
        selectedSlotKey: '',
        suggestionCallout: null,
        filters: {
          ...state.filters,
          date: action.date,
        },
      };

    case 'RESERVATION_CANCELLED':
      return {
        ...state,
        lookupView: null,
      };

    case 'LOOKUP_RESOLVED':
      return {
        ...state,
        lookupView: action.lookupView,
      };

    case 'INSPECTOR_RECORDED': {
      const { fpType, status, endpoint, title, message, time } = action.entry;
      return {
        ...state,
        inspector: { fpType, status, endpoint, title, message },
        logs: [{ fpType, status, endpoint, message, time }, ...state.logs].slice(
          0,
          MAX_LOG_ENTRIES
        ),
      };
    }

    case 'LOGS_CLEARED':
      return {
        ...state,
        logs: [],
      };

    default:
      return state;
  }
};

// Kontener stanu — jedyne miejsce przechowujące referencję do aktualnego stanu
const createStore = (reducer, initialState) => {
  let currentState = initialState;
  const listeners = new Set();

  return {
    getState: () => currentState,
    dispatch: (action) => {
      const prevState = currentState;
      const nextState = reducer(prevState, action);
      if (nextState !== prevState) {
        currentState = nextState;
        listeners.forEach((listener) => listener(nextState, prevState));
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

// ============================================================================
// 2. POWŁOKA IMPERATYWNA — DOM, HTTP (fetch) I ZDARZENIA
// ============================================================================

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

const store = createStore(appReducer, createInitialState(formatDateISO(new Date())));

const recordInspector = ({ fpType, status, endpoint, title, message }) => {
  const time = new Date().toLocaleTimeString('pl-PL', { hour12: false });
  store.dispatch({
    type: 'INSPECTOR_RECORDED',
    entry: { fpType, status, endpoint, title, message, time },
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

// --- Renderery DOM (reagują wyłącznie na zmiany w store) ---

const renderInspectorBanner = (inspector) => {
  const variant = String(inspector.fpType).toLowerCase();
  fpBanner.className = `fp-banner fp-${variant}`;
  fpBannerBadge.textContent = inspector.fpType === 'IDLE' ? 'READY' : inspector.fpType;
  fpBannerTitle.textContent = inspector.title;
  fpBannerMessage.textContent = inspector.message;
  fpBannerMeta.textContent =
    inspector.status !== null ? `HTTP ${inspector.status} · ${inspector.endpoint}` : '—';
};

const renderLog = (logs) => {
  fpLogList.textContent = '';
  logs.forEach((entry) => {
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

const renderRoomSelect = (rooms) => {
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

const syncFilterInputs = (filters) => {
  if (filterDate.value !== filters.date) {
    filterDate.value = filters.date;
  }
  if (filterMinCapacity.value !== filters.minCapacity) {
    filterMinCapacity.value = filters.minCapacity;
  }
  if (filterEquipment.value !== filters.equipment) {
    filterEquipment.value = filters.equipment;
  }
};

const renderRoomsAndSlots = ({ roomSlotEntries, highlightedRoomId, selectedSlotKey }) => {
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
    if (highlightedRoomId === room.id) {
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
      if (selectedSlotKey === slotKey) {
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
          store.dispatch({ type: 'SLOT_SELECTED', roomId: room.id, slotKey });
          bookingGuest.focus();
        });
      }

      slotsGrid.appendChild(btn);
    });

    card.append(top, slotsGrid);
    roomsContainer.appendChild(card);
  });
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

const renderSuggestionCallout = (callout) => {
  if (!callout) {
    suggestionResult.classList.add('hidden');
    return;
  }
  suggestionResult.className = `inline-callout callout-${callout.variant}`;
  suggestionResult.textContent = callout.text;
  suggestionResult.classList.remove('hidden');
};

const renderLookupResult = (lookupView) => {
  if (!lookupView) {
    lookupResult.classList.add('hidden');
    return;
  }
  lookupResult.className = `lookup-result lookup-${lookupView.variant}`;
  lookupResult.textContent = lookupView.text;
  lookupResult.classList.remove('hidden');
};

const renderChanges = (next, prev) => {
  if (next.allRooms !== prev.allRooms) {
    renderRoomSelect(next.allRooms);
  }
  if (next.filters !== prev.filters) {
    syncFilterInputs(next.filters);
  }
  if (
    next.roomSlotEntries !== prev.roomSlotEntries ||
    next.highlightedRoomId !== prev.highlightedRoomId ||
    next.selectedSlotKey !== prev.selectedSlotKey
  ) {
    renderRoomsAndSlots(next);
  }
  if (next.reservations !== prev.reservations) {
    renderReservations(next.reservations);
  }
  if (next.inspector !== prev.inspector) {
    renderInspectorBanner(next.inspector);
  }
  if (next.logs !== prev.logs) {
    renderLog(next.logs);
  }
  if (next.suggestionCallout !== prev.suggestionCallout) {
    renderSuggestionCallout(next.suggestionCallout);
  }
  if (next.lookupView !== prev.lookupView) {
    renderLookupResult(next.lookupView);
  }
};

store.subscribe(renderChanges);

// --- Operacje HTTP ---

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

const loadAllRoomsForSelect = async () => {
  const { payload } = await apiRequest('/api/rooms');
  if (payload.ok && Array.isArray(payload.data)) {
    store.dispatch({ type: 'ROOMS_CATALOG_LOADED', rooms: payload.data });
  }
};

const loadFilteredRoomsAndSlots = async (logToInspector = false) => {
  const { filters } = store.getState();
  const roomsUrl = buildRoomsQueryUrl(filters);

  const { status, payload } = await apiRequest(roomsUrl);
  if (!payload.ok) {
    recordInspector({
      fpType: payload.fpType,
      status,
      endpoint: `GET ${roomsUrl}`,
      title: `Błąd walidacji (${payload.error.code})`,
      message: payload.error.message,
    });
    return;
  }

  const rooms = payload.data;
  const date = filters.date || formatDateISO(new Date());
  const slotResponses = await Promise.all(
    rooms.map((room) =>
      apiRequest(`/api/rooms/${encodeURIComponent(room.id)}/slots?date=${encodeURIComponent(date)}`)
    )
  );

  const entries = slotResponses
    .filter((res) => res.payload.ok)
    .map((res) => res.payload.data);

  store.dispatch({ type: 'ROOM_SLOTS_LOADED', entries });

  if (logToInspector) {
    recordInspector({
      fpType: payload.fpType,
      status,
      endpoint: `GET ${roomsUrl}`,
      title: `Załadowano ${rooms.length} sal(e) na dzień ${date}`,
      message:
        rooms.length > 0
          ? 'Sloty 08:00–18:00 wygenerowane przez map().'
          : 'Żadna sala nie pasuje do wybranych filtrów.',
    });
  }
};

const loadReservations = async () => {
  const { payload } = await apiRequest('/api/reservations');
  if (payload.ok) {
    store.dispatch({ type: 'RESERVATIONS_LOADED', reservations: payload.data });
  }
};

const handleCancelReservation = async (id) => {
  const endpoint = `DELETE /api/reservations/${id}`;
  const { status, payload } = await apiRequest(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (payload.ok) {
    store.dispatch({ type: 'RESERVATION_CANCELLED' });
    recordInspector({
      fpType: payload.fpType,
      status,
      endpoint,
      title: `Anulowano rezerwację ${payload.data.id}`,
      message: `${payload.data.roomName}, ${payload.data.date} (${payload.data.timeRange}) — stan zaktualizowany niemutowalnie.`,
    });
    await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(false)]);
  } else {
    recordInspector({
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
    store.dispatch({
      type: 'LOOKUP_RESOLVED',
      lookupView: {
        variant: 'none',
        text: 'Podaj identyfikator rezerwacji (np. res-101).',
      },
    });
    return;
  }

  const endpoint = `GET /api/reservations/${id}`;
  const { status, payload } = await apiRequest(`/api/reservations/${encodeURIComponent(id)}`);

  if (payload.fpType === 'Some') {
    const r = payload.data;
    store.dispatch({
      type: 'LOOKUP_RESOLVED',
      lookupView: {
        variant: 'some',
        text: `Some(${r.id}): ${r.roomName} · ${r.date} ${r.timeRange} (${r.durationHours} h) · ${r.guestName}, ${r.attendees} os.${r.notes ? ` · Notatka: ${r.notes}` : ''}`,
      },
    });
    recordInspector({
      fpType: 'Some',
      status,
      endpoint,
      title: `Znaleziono rezerwację ${r.id}`,
      message: `${r.roomName}, ${r.date} ${r.timeRange} (${r.guestName}).`,
    });
  } else {
    store.dispatch({
      type: 'LOOKUP_RESOLVED',
      lookupView: {
        variant: 'none',
        text: `None: ${payload.error?.message ?? 'Brak rezerwacji o podanym ID.'}`,
      },
    });
    recordInspector({
      fpType: 'None',
      status,
      endpoint,
      title: 'Brak wyniku wyszukiwania (Maybe = None)',
      message: payload.error?.message ?? `Nie znaleziono rezerwacji "${id}".`,
    });
  }
};

// --- Zdarzenia UI ---

filterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const nextDate = filterDate.value || formatDateISO(new Date());
  bookingDate.value = nextDate;
  store.dispatch({
    type: 'FILTERS_UPDATED',
    filters: {
      date: nextDate,
      minCapacity: filterMinCapacity.value,
      equipment: filterEquipment.value,
    },
  });
  await loadFilteredRoomsAndSlots(true);
});

resetFiltersBtn.addEventListener('click', async () => {
  store.dispatch({ type: 'FILTERS_RESET', today: formatDateISO(new Date()) });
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
    store.dispatch({
      type: 'SUGGESTION_RESOLVED',
      highlightedRoomId: room.id,
      filterDate: body.date,
      callout: {
        variant: 'some',
        text: `Some: Najlepiej dopasowana sala to ${room.name} (pojemność ${room.capacity} os., piętro ${room.floor}). Została automatycznie wybrana.`,
      },
    });
    recordInspector({
      fpType: 'Some',
      status,
      endpoint,
      title: `Zasugerowano salę: ${room.name}`,
      message: `Najmniejsza wolna sala spełniająca wymagania (${body.attendees} os., ${formatHour(body.startHour)}–${formatHour(body.endHour)}).`,
    });
    await loadFilteredRoomsAndSlots(false);
  } else if (payload.fpType === 'None') {
    store.dispatch({
      type: 'SUGGESTION_RESOLVED',
      highlightedRoomId: '',
      callout: {
        variant: 'none',
        text: `None: ${payload.message}`,
      },
    });
    recordInspector({
      fpType: 'None',
      status,
      endpoint,
      title: 'Brak pasującej sali (Maybe = None)',
      message: payload.message,
    });
  } else {
    store.dispatch({
      type: 'SUGGESTION_RESOLVED',
      highlightedRoomId: store.getState().highlightedRoomId,
      callout: {
        variant: 'left',
        text: `Left (${payload.error.code}): ${payload.error.message}`,
      },
    });
    recordInspector({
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
  store.dispatch({ type: 'SUGGESTION_CLEARED' });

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
    bookingGuest.value = '';
    bookingNotes.value = '';
    store.dispatch({
      type: 'RESERVATION_CREATED',
      roomId: r.roomId,
      date: r.date,
    });
    recordInspector({
      fpType: 'Right',
      status,
      endpoint,
      title: `Utworzono rezerwację ${r.id}`,
      message: `${r.roomName}, ${r.date} (${r.timeRange}) dla ${r.guestName} (${r.attendees} os.).`,
    });
    await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(false)]);
  } else {
    recordInspector({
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
  store.dispatch({ type: 'LOGS_CLEARED' });
});

// Inicjalizacja aplikacji
const init = async () => {
  const { filters } = store.getState();
  syncFilterInputs(filters);
  bookingDate.value = filters.date;
  populateHourSelects();
  await loadAllRoomsForSelect();
  await Promise.all([loadReservations(), loadFilteredRoomsAndSlots(true)]);
};

init();
