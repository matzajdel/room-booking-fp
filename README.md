# Dokumentacja projektu: System Rezerwacji Sal Konferencyjnych

Aplikacja pozwala przeglądać sale konferencyjne, sprawdzać ich obłożenie godzinowe, wyszukiwać najlepszą wolną salę według podanych kryteriów, tworzyć oraz anulować rezerwacje. Cała logika została napisana bez wyjątków, bez `null`/`undefined` i bez mutowania danych, w oparciu o własne implementacje typów `Maybe` oraz `Either` i transformacje `map`.

## 0. Uruchomienie

```bash
cd room-booking-fp
npm install
npm run dev
```

Serwer domyślnie startuje na `http://localhost:3000` (port można zmienić zmienną środowiskową `PORT`).

Pozostałe skrypty z `package.json`:

- `npm start` — jednorazowe uruchomienie (`tsx src/server.ts`),
- `npm run typecheck` — sprawdzenie typów bez generowania plików (`tsc --noEmit`),
- `npm run build` — kompilacja TypeScript do `dist/`,
- `npm test` — testy jednostkowe (`tsx --test tests/*.test.ts`).

## 1. Zakres i założenia projektu

Celem było zrobienie systemu backend + frontend w architekturze **Functional Core, Imperative Shell**:

- **rdzeń funkcyjny** (`src/fp/`, `src/domain/`) zawiera wyłącznie czyste funkcje — wynik zależy tylko od argumentów wejściowych,
- **powłoka imperatywna** (`src/data/`, `src/api/`, `src/server.ts`) odpowiada za przechowywanie stanu w pamięci, obsługę HTTP, generowanie bieżącej daty i serwowanie plików statycznych.

Zastosowane technologie:

- Node.js 22 (ESM), TypeScript 5.8,
- Express 5.1 oraz `tsx` do uruchamiania plików `.ts` bez ręcznej kompilacji,
- wbudowany `node:test` i `node:assert/strict` do testów jednostkowych,
- frontend w HTML5, CSS3 i Vanilla JS (ES Modules), serwowany przez `express.static`.

## 2. Struktura katalogów

```text
room-booking-fp/
├── package.json
├── tsconfig.json
├── README.md
├── DOKUMENTACJA.md
├── screens/
│   ├── fp-inspector.png
│   ├── przegladarka-sal.png
│   ├── nowa-rezerwacja.png
│   └── lista-rezerwacji.png
├── src/
│   ├── fp/
│   │   ├── maybe.ts               # własna implementacja Maybe<T> (Some / None)
│   │   ├── either.ts              # własna implementacja Either<L, R> (Left / Right)
│   │   └── utils.ts               # pipe, compose, parsery, walidacja dat, findFirst
│   ├── domain/
│   │   ├── types.ts               # modele danych, DTO i unia błędów DomainError
│   │   ├── validation.ts          # walidatory zwracające Either
│   │   ├── slots.ts               # sloty 08:00-18:00 i mapowanie rezerwacji na DTO
│   │   └── reservationService.ts  # operacje biznesowe i algorytm suggestBestRoom
│   ├── data/
│   │   └── store.ts               # dane startowe (5 sal, 4 rezerwacje) i referencja stanu
│   ├── api/
│   │   ├── httpAdapter.ts         # zamiana Either/Maybe na JSON przez fold()
│   │   └── routes.ts              # endpointy Express
│   └── server.ts                  # konfiguracja aplikacji Express i obsługa plików statycznych
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
└── tests/
    ├── fp.test.ts                 # testy praw funktorów/monad i ochrony przed null
    └── domain.test.ts             # testy reguł domenowych, kolizji, sugestii i slotów
```

## 3. Reguły funkcyjne i sposób ich realizacji

W projekcie obowiązują konkretne ograniczenia dla katalogów `src/fp/` oraz `src/domain/`:

1. **Brak wyjątków w domenie** — zero `throw`, `try`, `catch`. Każdy błąd walidacyjny albo biznesowy jest wartością `Left<DomainError>`. Wyjątkiem w całej aplikacji jest middleware w `src/server.ts`, które przechwytuje błąd składni JSON rzucony przez sam `express.json()` i zamienia go na odpowiedź `400` z `fpType: "Left"`.
2. **Brak `null` i `undefined` w logice domenowej** — wszystkie opcjonalne pola w domenie (np. notatka przy rezerwacji, filtry `minCapacity` i `equipment`, wynik wyszukiwania sali/rezerwacji) mają typ `Maybe<T>`. Funkcja `fromNullable` istnieje tylko w `src/fp/maybe.ts` i jest używana na brzegu aplikacji (w `src/api/`), żeby zamienić surowe dane z `req.query` i `req.body` na `Maybe`.
3. **Niemutowalność** — wszystkie interfejsy i tablice w domenie są oznaczone jako `readonly`. Zamiast `push`, `pop`, `splice` i `sort` używane są `map`, `filter`, `reduce`, `toSorted` oraz operator spread (`[...reservations, reservation]`).
4. **Czystość i deterministyczność** — `createReservation` dostaje `now: Date` oraz `newId: string` jako argumenty zamiast wywoływać `new Date()` czy losować ID w środku. Dzięki temu funkcje domenowe są przewidywalne i nie zależą od zegara systemowego ani globalnego licznika.

Sprawdzenie statyczne potwierdziło, że w `src/fp/*.ts` i `src/domain/*.ts` nie ma żadnego wystąpienia `throw`, `try`, `catch`, `.push(`, `.pop(`, `.splice(`, `.sort(` ani importów `express` / `store`, a w `src/domain/*.ts` dodatkowo nie ma słów kluczowych `null` i `undefined`.

## 4. Prymitywy funkcyjne (`src/fp/`)

### 4.1. `Maybe<T>` (`src/fp/maybe.ts`)

`Maybe` reprezentuje wartość, która może istnieć (`Some`) albo nie (`None`). Daje metody `map`, `flatMap`, `filter`, `getOrElse`, `fold` i `toEither`. Metoda `toEither` służy do przejścia z wyszukiwania opcjonalnego do łańcucha błędów `Either`, kiedy brak elementu staje się błędem domenowym (np. brak sali -> `ROOM_NOT_FOUND`).

```ts
export interface Maybe<T> {
  readonly isSome: boolean;
  readonly isNone: boolean;
  map<U extends NonNullable<unknown>>(fn: (value: T) => U): Maybe<U>;
  flatMap<U extends NonNullable<unknown>>(fn: (value: T) => Maybe<U>): Maybe<U>;
  filter(predicate: (value: T) => boolean): Maybe<T>;
  getOrElse(defaultValue: T): T;
  fold<U>(onNone: () => U, onSome: (value: T) => U): U;
  toEither<L>(onNoneError: () => L): Either<L, T>;
}
```

Dla `None` istnieje jedna współdzielona instancja `NONE_INSTANCE`, żeby nie alokować niepotrzebnie nowych obiektów. Poniżej fragment pokazujący, jak `Some` i `None` różnią się zachowaniem przy `map`, `filter` i `toEither`:

```ts
class Some<T extends NonNullable<unknown>> implements Maybe<T> {
  readonly isSome = true;
  readonly isNone = false;

  constructor(private readonly value: T) {}

  map<U extends NonNullable<unknown>>(fn: (value: T) => U): Maybe<U> {
    return some(fn(this.value));
  }

  flatMap<U extends NonNullable<unknown>>(fn: (value: T) => Maybe<U>): Maybe<U> {
    return fn(this.value);
  }

  filter(predicate: (value: T) => boolean): Maybe<T> {
    return predicate(this.value) ? this : none<T>();
  }

  getOrElse(_defaultValue: T): T {
    return this.value;
  }

  fold<U>(_onNone: () => U, onSome: (value: T) => U): U {
    return onSome(this.value);
  }

  toEither<L>(_onNoneError: () => L): Either<L, T> {
    return right<T, L>(this.value);
  }
}

class None<T> implements Maybe<T> {
  readonly isSome = false;
  readonly isNone = true;

  map<U extends NonNullable<unknown>>(_fn: (value: T) => U): Maybe<U> {
    return none<U>();
  }

  flatMap<U extends NonNullable<unknown>>(_fn: (value: T) => Maybe<U>): Maybe<U> {
    return none<U>();
  }

  filter(_predicate: (value: T) => boolean): Maybe<T> {
    return this;
  }

  getOrElse(defaultValue: T): T {
    return defaultValue;
  }

  fold<U>(onNone: () => U, _onSome: (value: T) => U): U {
    return onNone();
  }

  toEither<L>(onNoneError: () => L): Either<L, T> {
    return left<L, T>(onNoneError());
  }
}

const NONE_INSTANCE = new None<never>();

export const some = <T extends NonNullable<unknown>>(value: T): Maybe<T> =>
  value === null || value === undefined ? none<T>() : new Some<T>(value);
export const none = <T = never>(): Maybe<T> => NONE_INSTANCE;
export const fromNullable = <T>(
  value: T | null | undefined,
): Maybe<NonNullable<T>> =>
  value === null || value === undefined ? none<NonNullable<T>>() : some(value);
```

W praktyce `Some` przekazuje wartość dalej przez przekazaną funkcję, a `None` ignoruje `map`/`flatMap`/`filter` i dopiero w `getOrElse`, `fold` albo `toEither` wymusza jawne określenie, co zrobić z brakiem wartości. Ograniczenie `T extends NonNullable<unknown>` razem ze sprawdzeniem w czasie wykonania w `some(...)` uniemożliwia utworzenie `Some(null)` albo `Some(undefined)`. Dzięki temu nie ma tu ryzyka `Cannot read properties of undefined`.

### 4.2. `Either<L, R>` (`src/fp/either.ts`)

`Either` modeluje wynik operacji, który może się udać (`Right`) albo zakończyć błędem (`Left`). W odróżnieniu od wyjątków typ zwracany od razu mówi, że funkcja może zwrócić błąd.

```ts
export interface Either<L, R> {
  readonly isLeft: boolean;
  readonly isRight: boolean;
  map<U>(fn: (value: R) => U): Either<L, U>;
  mapLeft<U>(fn: (error: L) => U): Either<U, R>;
  flatMap<U>(fn: (value: R) => Either<L, U>): Either<L, U>;
  fold<U>(onLeft: (error: L) => U, onRight: (value: R) => U): U;
  getOrElse(defaultValue: R): R;
}
```

Przy użyciu `flatMap` pierwsze pojawienie się `Left` przerywa dalsze etapy potoku i przekazuje błąd na sam koniec bez dodatkowych `if`-ów:

```ts
class Left<L, R> implements Either<L, R> {
  readonly isLeft = true;
  readonly isRight = false;

  constructor(private readonly error: L) {}

  map<U>(_fn: (value: R) => U): Either<L, U> {
    return left<L, U>(this.error);
  }

  mapLeft<U>(fn: (error: L) => U): Either<U, R> {
    return left<U, R>(fn(this.error));
  }

  flatMap<U>(_fn: (value: R) => Either<L, U>): Either<L, U> {
    return left<L, U>(this.error);
  }

  fold<U>(onLeft: (error: L) => U, _onRight: (value: R) => U): U {
    return onLeft(this.error);
  }

  getOrElse(defaultValue: R): R {
    return defaultValue;
  }
}
```

Dla `Right` analogiczne metody uruchamiają przekazaną funkcję (`map` opakowuje wynik z powrotem w `right`, a `flatMap` zwraca gotowy `Either` wyprodukowany przez kolejny krok). `mapLeft` przydaje się, gdy chcemy przemapować sam typ błędu, nie dotykając ścieżki poprawnej.

### 4.3. Funkcje pomocnicze (`src/fp/utils.ts`)

W `utils.ts` znajdują się:

- `pipe` (przeciążenia do 5 transformacji) i `compose`,
- `trimToMaybe` oraz `normalizeWhitespace` do czyszczenia tekstów i notatek,
- `parseStrictInt`, `parsePositiveInt`, `parseUnknownInt`, `parseUnknownString` — bezpieczne parsowanie zwracające `Maybe` zamiast `NaN`,
- `formatDateISO`, `addDays`, `padTwo` — formatowanie dat lokalnych w formacie `YYYY-MM-DD`,
- `isValidDateString` — sprawdza nie tylko regex `YYYY-MM-DD`, ale też to, czy taka data faktycznie istnieje w kalendarzu (odrzuca np. `2026-02-30`),
- `findFirst` — wyszukiwanie pierwszego pasującego elementu za pomocą `reduce`, zwracające `Maybe<T>`.

Przykład użycia `reduce` w `findFirst` zamiast wbudowanego `Array.prototype.find`, które zwraca `T | undefined`:

```ts
export const findFirst = <T>(
  items: readonly T[],
  predicate: (item: T) => boolean,
): Maybe<T> =>
  items.reduce<Maybe<T>>(
    (found, item) =>
      found.isSome ? found : predicate(item) ? some(item) : none(),
    none(),
  );
```

Sprawdzenie `found.isSome` gwarantuje, że zostaje pierwszy pasujący element (kolejne iteracje po prostu go przepuszczają).

A tutaj bezpieczne sprawdzanie daty kalendarzowej — samo dopasowanie regexa nie wyłapie np. `2026-02-30`, więc po zbudowaniu obiektu `Date` porównuję z powrotem rok, miesiąc i dzień:

```ts
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isValidDateString = (value: string): boolean => {
  const match = ISO_DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
};
```

W `utils.ts` użyty jest jeszcze `parsePositiveInt`, który składa istniejącą funkcję z `filter`, a `compose` buduje m.in. `normalizeWhitespace` (oraz `formatHour` w `src/domain/slots.ts`):

```ts
const trimText = (text: string): string => text.trim();
const collapseSpaces = (text: string): string => text.replace(/\s+/g, " ");

export const normalizeWhitespace = compose(collapseSpaces, trimText);

export const parsePositiveInt = (raw: string): Maybe<number> =>
  parseStrictInt(raw).filter((value) => value >= 1);
```

Z kolei `pipe` spina wieloetapowe transformacje od lewej do prawej — jest wykorzystane w `suggestBestRoom` (`src/domain/reservationService.ts`), `mapReservationsToDTO` (`src/domain/slots.ts`) oraz `readOptionalParam` (`src/api/httpAdapter.ts`).

## 5. Warstwa domenowa (`src/domain/`)

### 5.1. Modele i błędy (`src/domain/types.ts`)

Dozwolone wyposażenie sali to unia stringów:

```ts
export type Equipment = "projector" | "whiteboard" | "video-conf" | "coffee";
```

Błędy domenowe są unią dyskryminowaną `DomainError`, gdzie każdy wariant niesie od razu swój kod i status HTTP:

| Kod błędu               | Status HTTP | Kiedy występuje                                                                                      |
| ----------------------- | ----------: | ---------------------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`      |         400 | puste pole wymagane, zły format/wartość daty, liczba osób < 1, nieznany sprzęt, notatka > 200 znaków |
| `INVALID_TIME_RANGE`    |         400 | godziny spoza 08:00–18:00, niecałkowite albo `endHour <= startHour`                                  |
| `PAST_DATE`             |         400 | próba rezerwacji lub wyszukania sugestii sali dla daty wcześniejszej niż `now`                       |
| `ROOM_NOT_FOUND`        |         404 | brak sali o podanym `roomId`                                                                         |
| `RESERVATION_NOT_FOUND` |         404 | brak rezerwacji o podanym `reservationId`                                                            |
| `CAPACITY_EXCEEDED`     |         400 | liczba uczestników większa niż pojemność sali                                                        |
| `TIME_CONFLICT`         |         409 | nakładający się przedział godzinowy dla tej samej sali i daty                                        |

### 5.2. Potok tworzenia rezerwacji (`src/domain/reservationService.ts`)

Funkcja `createReservation` składa walidację i reguły biznesowe w jeden łańcuch `Either` (Railway-Oriented Programming):

```ts
export const createReservation = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  rawInput: CreateReservationInput,
  now: Date,
  newId: string,
): Either<DomainError, CreateReservationResult> =>
  validateCreateReservationInput(rawInput).flatMap((input) =>
    validateNotPastDate(input.date, now).flatMap((validDate) =>
      findRoomById(rooms, input.roomId)
        .toEither(() => roomNotFoundError(input.roomId))
        .flatMap((room) => validateRoomCapacity(room, input.attendees))
        .flatMap((room) =>
          validateNoTimeConflict(
            reservations,
            room,
            validDate,
            input.startHour,
            input.endHour,
          ),
        )
        .map((): CreateReservationResult => {
          const reservation: Reservation = {
            id: newId,
            roomId: input.roomId,
            guestName: input.guestName,
            date: validDate,
            startHour: input.startHour,
            endHour: input.endHour,
            attendees: input.attendees,
            notes: input.notes,
          };
          const nextReservations: readonly Reservation[] = [
            ...reservations,
            reservation,
          ];
          return {
            reservation,
            reservationDTO: toReservationDTO(rooms, reservation),
            reservations: nextReservations,
          };
        }),
    ),
  );
```

Kolejność ma znaczenie: najpierw odrzucane są błędne dane wejściowe i daty w przeszłości, potem następuje konwersja `Maybe` z `findRoomById` na `Either` (`ROOM_NOT_FOUND`), dalej sprawdzana jest pojemność (`CAPACITY_EXCEEDED`), a na końcu kolizja terminów (`TIME_CONFLICT`). Jeśli wszystkie kroki zwrócą `Right`, funkcja buduje nową rezerwację i nową tablicę `reservations` bez ruszania wejściowej listy.

Warunek nakładania się przedziałów to standardowe `startA < endB && startB < endA`, więc rezerwacje stykające się na granicy (np. `10:00 - 12:00` i `12:00 - 14:00`) nie kolidują ze sobą.

### 5.2a. Przykłady walidatorów (`src/domain/validation.ts`)

Notatka jest opcjonalna (`Maybe<string>`). Najpierw przez `map` normalizowane są białe znaki, potem `filter` zamienia pusty ciąg na `None`. Dopiero w `fold` sprawdzany jest limit znaków (`MAX_NOTES_LENGTH = 200`):

```ts
export const validateNotes = (
  rawNotes: Maybe<string>,
): Either<DomainError, Maybe<string>> => {
  const cleaned = rawNotes
    .map(normalizeWhitespace)
    .filter((text) => text.length > 0);
  return cleaned.fold(
    () => right<Maybe<string>, DomainError>(none()),
    (text) =>
      text.length <= MAX_NOTES_LENGTH
        ? right<Maybe<string>, DomainError>(some(text))
        : left(
            validationError(
              `Notatka może zawierać maksymalnie ${MAX_NOTES_LENGTH} znaków.`,
            ),
          ),
  );
};
```

Z kolei sprawdzanie kolizji terminów zwraca `Right(room)`, gdy termin jest wolny (dzięki czemu można go od razu przekazać do kolejnego `.map` lub `.flatMap`), albo `Left` z kodem `TIME_CONFLICT`:

```ts
export const validateNoTimeConflict = (
  reservations: readonly Reservation[],
  room: Room,
  date: string,
  startHour: number,
  endHour: number,
): Either<DomainError, Room> => {
  const hasConflict = reservations.some(
    (reservation) =>
      reservation.roomId === room.id &&
      reservation.date === date &&
      doRangesOverlap(
        startHour,
        endHour,
        reservation.startHour,
        reservation.endHour,
      ),
  );

  return hasConflict
    ? left(
        timeConflictError(room.name, date, formatTimeRange(startHour, endHour)),
      )
    : right(room);
};
```

Łączenie pojedynczych walidatorów dla całego formularza wygląda tak (zagnieżdżone `flatMap` pozwalają zachować dostęp do wcześniej zwalidowanych pól w TypeScript bez zewnętrznych obiektów pośrednich):

```ts
export const validateCreateReservationInput = (
  input: CreateReservationInput,
): Either<DomainError, ValidatedReservationInput> =>
  validateNonEmptyText("Sala", input.roomId).flatMap((roomId) =>
    validateNonEmptyText("Imię rezerwującego", input.guestName).flatMap(
      (guestName) =>
        validateDateFormat(input.date).flatMap((date) =>
          validateTimeRange(input.startHour, input.endHour).flatMap(
            ({ startHour, endHour }) =>
              validateAttendees(input.attendees).flatMap((attendees) =>
                validateNotes(input.notes).map((notes) => ({
                  roomId,
                  guestName,
                  date,
                  startHour,
                  endHour,
                  attendees,
                  notes,
                })),
              ),
          ),
        ),
    ),
  );
```

### 5.3. Sugestia najlepszej sali (`suggestBestRoom`)

Algorytm bierze listę sal, istniejące rezerwacje i kryteria (`date`, `startHour`, `endHour`, `attendees`, opcjonalne `equipment: Maybe<Equipment>`):

1. odrzuca sale o za małej pojemności (`room.capacity >= criteria.attendees`),
2. jeśli podano sprzęt, sprawdza `room.equipment.includes(eq)` (przez `criteria.equipment.fold(() => true, ...)`),
3. zostawia tylko sale wolne w zadanym oknie godzinowym (`isRoomAvailable`),
4. sortuje niemutowalnie przez `toSorted` rosnąco po pojemności, a przy remisie alfabetycznie po nazwie,
5. wybiera pierwszy element przez `reduce`, zwracając `Maybe<Room>` (`Some` albo `None`).

Dzięki temu system zawsze proponuje najmniejszą wystarczającą salę, a nie pierwszą z brzegu wielką salę konferencyjną.

```ts
export const suggestBestRoom = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  criteria: RoomSuggestionCriteria,
): Maybe<Room> =>
  pipe(
    rooms,
    (list) => list.filter((room) => room.capacity >= criteria.attendees),
    (list) =>
      list.filter((room) =>
        criteria.equipment.fold(
          () => true,
          (eq) => room.equipment.includes(eq),
        ),
      ),
    (list) =>
      list.filter((room) =>
        isRoomAvailable(
          room.id,
          criteria.date,
          criteria.startHour,
          criteria.endHour,
          reservations,
        ),
      ),
    (list) =>
      list.toSorted(
        (a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name),
      ),
    (sorted) =>
      sorted.reduce<Maybe<Room>>(
        (best, room) => (best.isSome ? best : some(room)),
        none(),
      ),
  );
```

`toSorted` (z ES2023) zamiast `sort` — wejściowa lista sal nigdy nie jest modyfikowana w miejscu. Jeśli żaden pokój nie przejdzie filtrów, `reduce` zwraca początkowe `none()`.

### 5.4. Sloty czasowe i mapowanie DTO (`src/domain/slots.ts`)

- `WORK_HOURS` to stała tablica `[8, 9, 10, 11, 12, 13, 14, 15, 16, 17]`.
- `generateSlotsForRoom` używa `WORK_HOURS.map(...)` do zamiany godzin na 10 obiektów `TimeSlot` ze statusem `'available'` albo `'booked'`.
- `toTimeSlotDTO` zamienia `TimeSlot` na obiekt gotowy do serializacji JSON — pola `reservationId` i `guestName` dokładane są tylko wtedy, gdy `Maybe` jest `Some`.
- `toReservationDTO` przez `Maybe.map` wyciąga nazwę sali, czyści opcjonalną notatkę (`normalizeWhitespace`), liczy `durationHours` i skleja przedział w formacie `"10:00 - 12:00"`.
- `mapReservationsToDTO` sortuje rezerwacje niemutowalnie (`toSorted`) według daty, godziny rozpoczęcia i `roomId`, a następnie mapuje każdą przez `.map(...)`.

Fragment generowania slotów dla danej sali i daty:

```ts
export const generateSlotsForRoom = (
  roomId: string,
  date: string,
  reservations: readonly Reservation[],
): readonly TimeSlot[] => {
  const roomBookings = reservations.filter(
    (reservation) => reservation.roomId === roomId && reservation.date === date,
  );

  return WORK_HOURS.map((hour): TimeSlot => {
    const matching = findFirst(roomBookings, (booking) =>
      doRangesOverlap(hour, hour + 1, booking.startHour, booking.endHour),
    );

    return matching.fold<TimeSlot>(
      () => ({
        hour,
        label: formatTimeRange(hour, hour + 1),
        status: "available",
        reservationId: matching.map((b) => b.id),
        guestName: matching.map((b) => b.guestName),
      }),
      (booking) => ({
        hour,
        label: formatTimeRange(hour, hour + 1),
        status: "booked",
        reservationId: matching.map((b) => b.id),
        guestName: matching.map((b) => b.guestName),
      }),
    );
  });
};
```

Oraz zamiana surowej rezerwacji na DTO dla frontendu — nazwy sali i notatki nie są pobierane przez ryzykowne odwołania, tylko przechodzą przez `Maybe.map` i kończą się `getOrElse`:

```ts
export const toReservationDTO = (
  rooms: readonly Room[],
  reservation: Reservation,
): ReservationDTO => {
  const roomName = findFirst(rooms, (room) => room.id === reservation.roomId)
    .map((room) => room.name)
    .getOrElse(`Nieznana sala (${reservation.roomId})`);

  const formattedNotes = reservation.notes
    .map(normalizeWhitespace)
    .filter((text) => text.length > 0)
    .getOrElse("");

  return {
    id: reservation.id,
    roomId: reservation.roomId,
    roomName,
    guestName: reservation.guestName,
    date: reservation.date,
    startHour: reservation.startHour,
    endHour: reservation.endHour,
    durationHours: reservation.endHour - reservation.startHour,
    timeRange: formatTimeRange(reservation.startHour, reservation.endHour),
    attendees: reservation.attendees,
    notes: formattedNotes,
  };
};
```

### 5.5. Anulowanie rezerwacji (`cancelReservation`)

Wyszukuje rezerwację przez `findReservationById(...).toEither(() => reservationNotFoundError(reservationId))` i w `map` tworzy nową tablicę bez usuniętego elementu (`reservations.filter((r) => r.id !== cancelled.id)`).

## 6. Dane startowe, adapter HTTP i API

### 6.1. Dane startowe (`src/data/store.ts`)

Po uruchomieniu serwera w magazynie jest 5 sal i 4 przykładowe rezerwacje wyliczane względem aktualnej daty serwera (`today` i `tomorrow`):

| ID sali        | Nazwa        | Piętro | Pojemność | Wyposażenie                                       |
| -------------- | ------------ | -----: | --------: | ------------------------------------------------- |
| `sala-lambda`  | Sala Lambda  |      1 |         2 | `whiteboard`, `coffee`                            |
| `sala-turing`  | Sala Turing  |      1 |         4 | `whiteboard`, `video-conf`                        |
| `sala-church`  | Sala Church  |      2 |         6 | `projector`, `whiteboard`, `coffee`               |
| `sala-curry`   | Sala Curry   |      2 |        10 | `projector`, `video-conf`, `whiteboard`           |
| `sala-haskell` | Sala Haskell |      3 |        16 | `projector`, `video-conf`, `whiteboard`, `coffee` |

Licznik nowych identyfikatorów startuje od `105` (`res-105`, `res-106`, ...) i jest inkrementowany wyłącznie wtedy, gdy `createReservation` zwróci `Right` — odrzucone żądania nie spalają kolejnych numerów.

### 6.2. Adapter HTTP (`src/api/httpAdapter.ts`)

W `routes.ts` nie ma ręcznych `if/else` obsługujących błędy domenowe. Odpowiedzi powstają przez trzy funkcje pomocnicze korzystające z `.fold(...)`:

- `sendEither(res, either, successStatus = 200)` — `Left` mapuje na `error.httpStatus` z `{ fpType: "Left", ok: false, error: { code, message } }`, a `Right` na `successStatus` z `{ fpType: "Right", ok: true, data }`.
- `sendMaybe(res, maybe, notFoundMessage)` — `Some` -> `200`, `None` -> `404`.
- `sendMaybeOk(res, maybe, emptyMessage)` — używane w `/api/reservations/suggest`, gdzie brak pasującej sali nie jest błędem HTTP, tylko prawidłowym wynikiem `200` z `fpType: "None"`.

Cały adapter jest krótki — właśnie dzięki temu, że `.fold(...)` wymusza obsługę obu przypadków (`Left`/`Right` albo `None`/`Some`):

```ts
export const sendEither = <T>(
  res: Response,
  either: Either<DomainError, T>,
  successStatus = 200,
): Response =>
  either.fold(
    (error) =>
      res.status(error.httpStatus).json({
        fpType: "Left",
        ok: false,
        error: {
          code: error.code,
          message: error.message,
        },
      }),
    (data) =>
      res.status(successStatus).json({
        fpType: "Right",
        ok: true,
        data,
      }),
  );

export const readOptionalParam = (raw: unknown): Maybe<string> =>
  pipe(
    fromNullable(raw),
    (maybe) => maybe.flatMap(parseUnknownString),
    (maybe) => maybe.flatMap(trimToMaybe),
  );
```

A w `src/api/routes.ts` obsługa `POST /api/reservations` oddziela czyste wyliczenie `Either` od efektu ubocznego — zapis nowego stanu w `store` odbywa się dopiero na brzegu powłoki imperatywnej w `.fold(...)`, a nie wewnątrz `.map(...)`:

```ts
router.post("/reservations", (req, res) => {
  const rooms = store.getRooms();
  const reservations = store.getReservations();
  const now = new Date();
  const nextId = store.peekNextId();

  const result = parseCreateBody(req.body).flatMap((input) =>
    createReservation(rooms, reservations, input, now, nextId),
  );

  result.fold(
    (error) => sendEither(res, left(error)),
    (created) => {
      store.commitReservations(created.reservations, true);
      return sendEither(res, right(created.reservationDTO), 201);
    },
  );
});
```

Jeśli `parseCreateBody` albo `createReservation` zwróci `Left`, wywoływana jest wyłącznie pierwsza gałąź `fold` — stan w `store` zostaje nietknięty, licznik ID nie przeskakuje, a `sendEither` odsyła odpowiedni status (`400`, `404` albo `409`). Analogicznie działa `DELETE /api/reservations/:id`.

### 6.3. Zestaw endpointów (`src/api/routes.ts`)

| Metoda   | Endpoint                    | Parametry / body                                                     | Odpowiedzi                                                                           |
| -------- | --------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `GET`    | `/api/rooms`                | opcjonalnie `?minCapacity=&equipment=`                               | `200 Right` (lista sal) lub `400 Left`                                               |
| `GET`    | `/api/rooms/:id/slots`      | `?date=YYYY-MM-DD` (domyślnie dziś)                                  | `200 Right` (sala + 10 slotów), `400 Left` (zła data), `404 Left` (`ROOM_NOT_FOUND`) |
| `GET`    | `/api/reservations`         | opcjonalnie `?roomId=&date=`                                         | `200 Right` (lista DTO) lub `400 Left`                                               |
| `GET`    | `/api/reservations/:id`     | parametr ścieżki `id`                                                | `200 Some` (DTO) lub `404 None`                                                      |
| `POST`   | `/api/reservations`         | `{ roomId, guestName, date, startHour, endHour, attendees, notes? }` | `201 Right` (utworzone DTO) albo `400` / `404` / `409 Left`                          |
| `POST`   | `/api/reservations/suggest` | `{ date, startHour, endHour, attendees, equipment? }`                | `200 Some` (sala), `200 None` (brak pasującej), `400 Left` (złe kryteria)            |
| `DELETE` | `/api/reservations/:id`     | parametr ścieżki `id`                                                | `200 Right` (usunięte DTO) lub `404 Left` (`RESERVATION_NOT_FOUND`)                  |

Przykładowa odpowiedź błędu konfliktu terminów (`409`):

```json
{
  "fpType": "Left",
  "ok": false,
  "error": {
    "code": "TIME_CONFLICT",
    "message": "Sala \"Sala Turing\" jest już zajęta w dniu 2026-12-28 w przedziale 09:00 - 11:00."
  }
}
```

## 7. Interfejs użytkownika (na podstawie zrzutów ekranu)

Frontend w `public/` jest prostą stroną typu single-page bez przeładowywania. Wszystkie dane wstawiane do DOM przechodzą przez `textContent` (brak sklejania HTML-a z danymi użytkownika).

Zarządzanie stanem po stronie przeglądarki w `public/app.js` również opiera się na podziale **Functional Core / Imperative Shell**:

- stan aplikacji nie jest globalnym mutowalnym obiektem — każda zmiana przechodzi przez czystą funkcję redukującą `appReducer(state, action) => nextState`, zwracającą nową kopię obiektu stanu bez mutowania pól ani tablic,
- kontener `createStore(appReducer, initialState)` trzyma jedyną referencję do aktualnego stanu i powiadamia subskrybenta `renderChanges(next, prev)`,

```js
const appReducer = (state, action) => {
  switch (action.type) {
    case "SLOT_SELECTED":
      return {
        ...state,
        highlightedRoomId: action.roomId,
        selectedSlotKey: action.slotKey,
      };

    case "INSPECTOR_RECORDED": {
      const { fpType, status, endpoint, title, message, time } = action.entry;
      return {
        ...state,
        inspector: { fpType, status, endpoint, title, message },
        logs: [
          { fpType, status, endpoint, message, time },
          ...state.logs,
        ].slice(0, MAX_LOG_ENTRIES),
      };
    }

    case "LOGS_CLEARED":
      return { ...state, logs: [] };

    default:
      return state;
  }
};
```

### 7.1. Panel FP Inspector

![Panel FP Inspector pokazujący wynik Right dla GET /api/rooms](./screens/fp-inspector.png)

Na górze aplikacji znajduje się pasek pokazujący, co zwróciła warstwa funkcyjna z ostatniego żądania. Kolor i etykieta zależą wprost od pola `fpType`:

- zielony dla `Right` i `Some`,
- czerwony dla `Left` (razem z kodem błędu, np. `TIME_CONFLICT` lub `CAPACITY_EXCEEDED`),
- bursztynowy dla `None`.

Na zrzucie widać wynik początkowego ładowania strony (`HTTP 200 · GET /api/rooms` z etykietą `Right` i informacją `Załadowano 5 sal(e) na dzień 2026-12-28`). Pod banerem odkłada się krótka historia ostatnich 8 operacji wraz z godziną wykonania; przycisk `Wyczyść historię` usuwa wpisy z widoku.

### 7.2. Przeglądarka sal i oś czasu

![Przeglądarka sal z filtrami oraz godzinowymi slotami 08:00-18:00](./screens/przegladarka-sal.png)

Sekcja pokazuje listę sal pasujących do filtrów (`Data`, `Min. pojemność`, `Wymagany sprzęt`). Przy każdej karcie widać piętro, pojemność, identyfikator, tagi wyposażenia oraz pasek 10 godzinowych slotów (`08:00`–`17:00`, reprezentujących przedziały do `18:00`).

Na zrzucie (dzień `28.12.2026`) widać stan startowy:

- `Sala Lambda` i `Sala Haskell` są w całości wolne,
- `Sala Turing` ma zajęte godziny `09:00` i `10:00`,
- `Sala Church` ma zajęte `10:00` i `11:00`,
- `Sala Curry` ma zajęte `14:00` i `15:00`.

Kliknięcie zielonego slotu wpisuje salę, datę i wybraną godzinę (z końcem ustawionym na `+1 h`) do formularza po prawej stronie i przenosi fokus na pole z imieniem i nazwiskiem. Zajęte sloty są zablokowane i mają tooltip z nazwiskiem rezerwującego oraz ID rezerwacji.

### 7.3. Formularz nowej rezerwacji i sugestia sali

![Formularz nowej rezerwacji z przyciskiem sugestii sali](./screens/nowa-rezerwacja.png)

Formularz zawiera wybór sali, imię i nazwisko, datę, liczbę osób, przedział godzinowy, opcjonalny filtr sprzętu (używany przez sugestię) oraz opcjonalną notatkę.

Na zrzucie ustawiono `28.12.2026`, `4` osoby i przedział `10:00`–`12:00`, a jako sala widnieje `Sala Curry (maks. 10 os., p. 2)`. Jest to dobry przykład działania `suggestBestRoom`: w tym oknie czasowym mniejsze sale albo nie mieszczą 4 osób (`Sala Lambda`, poj. 2), albo są już zajęte (`Sala Turing` 09–11, `Sala Church` 10–12), więc kolejną najmniejszą pasującą salą jest właśnie `Sala Curry` zamiast 16-osobowej `Sali Haskell`.

Przycisk `Zasugeruj najlepszą salę` wysyła `POST /api/reservations/suggest` i w przypadku wyniku `Some` automatycznie zaznacza proponowaną salę oraz podświetla jej kartę na liście. Przycisk `Zarezerwuj` wysyła `POST /api/reservations` i w razie `Left` (np. kolizji albo zbyt małej pojemności) wypisuje konkretny błąd w **FP Inspectorze**.

### 7.4. Lista rezerwacji i wyszukiwanie po ID

![Lista rezerwacji z wyszukiwarką po ID i przyciskami Anuluj](./screens/lista-rezerwacji.png)

Tabela pokazuje dane już po przejściu przez `mapReservationsToDTO`, czyli z pełną nazwą sali zamiast samego `roomId`, wyliczonym czasem trwania (`2 h`, `3 h`) oraz sformatowanym przedziałem (`09:00 - 11:00`). Pusta notatka (`Maybe.None`) wyświetla się jako `—`, co widać przy rezerwacji `res-103`.

Na zrzucie oprócz czterech rezerwacji startowych (`res-101` do `res-104`) widać dodaną przez formularz rezerwację `res-105` (`Sala Curry`, `2026-12-28`, `10:00 - 12:00`, `2 h`, `Mateusz Zajdel`, `4`, `Daily`). Kolejność wierszy wynika z sortowania po dacie i godzinie rozpoczęcia (`res-105` stoi przed `res-103`, która jest o 14:00, a na końcu jest `res-104` na kolejny dzień).

Pole `Znajdź po ID` wywołuje `GET /api/reservations/:id` i pozwala szybko zobaczyć różnicę między `Some` a `None`. W ID w tabeli można też kliknąć bezpośrednio, żeby wyszukać dany wpis bez przepisywania go ręcznie. Przycisk `Anuluj` wysyła `DELETE /api/reservations/:id` i odświeża zarówno tabelę, jak i osie czasu.

## 8. Testy jednostkowe (`tests/`)

Ponieważ `src/fp/` i `src/domain/` zawierają czyste funkcje przyjmujące cały stan i datę `now` jako argumenty, testy jednostkowe nie wymagają uruchamiania serwera ani mockowania bazy. Uruchamiane są przez `npm test` (`tsx --test tests/*.test.ts`) z użyciem wbudowanego `node:test` i `node:assert/strict`.

- `tests/fp.test.ts` — weryfikuje prawa funktorów (tożsamość, kompozycja) i monad (lewa/prawa identyczność, łączność) dla `Maybe` oraz `Either`, ochronę `some()` przed `null`/`undefined` (przy zachowaniu wartości falsy: `0`, `""`, `false`), `mapLeft`, `pipe`, `compose`, `normalizeWhitespace`, parsery liczb i walidację daty kalendarzowej.
- `tests/domain.test.ts` — sprawdza `createReservation` (`Right` bez mutacji listy wejściowej, stykające się przedziały godzin, `TIME_CONFLICT` 409, `CAPACITY_EXCEEDED` 400, `PAST_DATE` 400, `ROOM_NOT_FOUND` 404, `INVALID_TIME_RANGE` 400, `VALIDATION_ERROR` 400), `validateSuggestionInput` (w tym odrzucenie przeszłej daty z `PAST_DATE`), `suggestBestRoom` (`Some` i `None`), `generateSlotsForRoom`, `getRoomSlots`, `mapReservationsToDTO` oraz `cancelReservation`.
