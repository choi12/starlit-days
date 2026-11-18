// 앱 세로 방이 여러 화면 크기에서 빈칸 없이 그려지고, 병·캐릭터·펫·물건 칸·반짝이는 별이 제자리에 있으며, 유리병 별이 유리 안에 차례로 쌓이는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUBBLE,
  DEFAULT_AVATARS,
  JAR_CAPACITY,
  JAR_H,
  JAR_W,
  PET_KINDS,
  ROOM_CORE_W,
  ROOM_ITEM_KINDS,
  ROOM_ITEM_SLOTS,
  ROOM_MIN_H,
  SHELF_FULL_JARS,
  SLOT_LINE,
  WARDROBE,
  avatarPerson,
  bubbleTail,
  friendIcon,
  gear,
  glassJar,
  guestbookIcon,
  heart,
  letter,
  lockIcon,
  miniJar,
  newsDot,
  pet,
  petTopLeft,
  RIBBON_COLOR,
  RIBBON_H,
  ribbonEnd,
  roomBackground,
  itemStage,
  roomItem,
  roomLayout,
  slotOutline,
  starFall,
  starJar,
  trashIcon,
  twinkle,
  visitIcon,
  type Grid,
  type ItemStage,
  type PetKind,
  type PlacedItem,
  type RoomItemKind,
  type RoomLayout,
  type RoomSlot,
  type Sex,
} from '../src/index.ts';

// 팔레트에 없는 글자는 sprite가 이 색으로 칠한다
const MISSING = '#f0f';
const SKY = '#100c30';
const SEXES: Sex[] = ['m', 'f'];
const petKinds = Object.keys(PET_KINDS) as PetKind[];
const STAGES: ItemStage[] = [0, 1, 2, 3, 4];

// 폭(가운데 120칸 + 남는 칸), 위 덮인 칸, 높이(가장 낮은 방부터 긴 화면까지)
const SIZES = [120, 121, 125, 128, 160].flatMap((w) =>
  [0, 16, 32].flatMap((top) =>
    [0, 1, 25, 60, 90].map((extra) => ({
      w,
      top,
      h: top + ROOM_MIN_H + extra,
    })),
  ),
);
const label = ({ w, h, top }: { w: number; h: number; top: number }) =>
  `${w}×${h} 위 ${top}`;

const overlaps = (a: RoomSlot, b: RoomSlot) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (l: RoomLayout, r: RoomSlot) =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= l.w && r.y + r.h <= l.h;
const box = (p: { x: number; y: number }, g: Grid): RoomSlot => ({
  ...p,
  w: g[0].length,
  h: g.length,
});
// 펫 중 가장 큰 그림이 서는 자리
const petBoxes = (l: RoomLayout) =>
  l.petSpots.flatMap((spot) =>
    petKinds.map((kind) => box(petTopLeft(spot, pet(kind)), pet(kind))),
  );

test('여러 화면 크기와 가득 찬 병 수로 배경을 w×h칸에 빈칸·빠진 색 없이 그린다', () => {
  for (const size of SIZES)
    for (const full of [0, 3, SHELF_FULL_JARS, SHELF_FULL_JARS + 4]) {
      const g = roomBackground(roomLayout(size.w, size.h, size.top), full);
      const name = `${label(size)} 병 ${full}`;
      assert.deepEqual([g[0].length, g.length], [size.w, size.h], name);
      assert.ok(
        g.every((row) => row.length === size.w),
        `${name}: 줄마다 폭이 다르다`,
      );
      assert.ok(
        g.flat().every((c) => c !== null && c !== MISSING),
        `${name}: 빈칸이나 팔레트에 없는 글자가 있다`,
      );
    }
});

test('지금 병과 가득 찬 병은 위 상태 표시 아래 화면 안에 있고 서로 겹치지 않는다', () => {
  for (const size of SIZES) {
    const l = roomLayout(size.w, size.h, size.top);
    const jars = [
      box(l.jar, starJar(0)),
      ...l.fullJars.map((p) => box(p, miniJar())),
    ];
    assert.equal(l.fullJars.length, SHELF_FULL_JARS);
    jars.forEach((a, i) => {
      assert.ok(inside(l, a) && a.y >= size.top, `${label(size)} 병 ${i}`);
      jars
        .slice(i + 1)
        .forEach((b) => assert.ok(!overlaps(a, b), `${label(size)} 병 ${i}`));
    });
  }
});

test('가득 찬 병은 선반 수까지만 그리고, n번째 병은 제자리에만 그린다', () => {
  const l = roomLayout(121, 238, 32);
  assert.deepEqual(
    roomBackground(l, SHELF_FULL_JARS + 4),
    roomBackground(l, SHELF_FULL_JARS),
  );
  for (let n = 1; n <= SHELF_FULL_JARS; n++) {
    const before = roomBackground(l, n - 1),
      now = roomBackground(l, n);
    const slot = box(l.fullJars[n - 1], miniJar());
    let changed = 0;
    now.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === before[y][x]) return;
        changed++;
        assert.ok(
          overlaps(slot, { x, y, w: 1, h: 1 }),
          `${n}번째 병이 자리 밖 ${x},${y}`,
        );
      }),
    );
    assert.ok(changed > 0, `${n}번째 병이 보이지 않는다`);
  }
});

test('캐릭터와 펫은 바닥 앞 러그에 서고 화면 안에 있다', () => {
  for (const size of SIZES) {
    const l = roomLayout(size.w, size.h, size.top);
    const people = box(l.person, avatarPerson(DEFAULT_AVATARS.m));
    // 바닥 색(ROOM_FLOOR)이 캐릭터 뒤에 오는 것을 전제로 정한 색이다
    assert.ok(people.y >= l.floorY, `${label(size)}: 머리가 벽에 걸린다`);
    for (const r of [people, ...petBoxes(l)])
      assert.ok(inside(l, r), `${label(size)}: 화면 밖 ${JSON.stringify(r)}`);
  }
});

test('펫은 어느 자리에서도 사람과 칸이 겹치지 않고, 처음 자리는 besidePet과 같다', () => {
  const l = roomLayout(121, 238, 32);
  const [right] = l.petSpots;
  assert.equal(right.side, 'right');
  assert.deepEqual(
    [right.x - l.person.x, right.y - l.person.y],
    [23, 30],
    'besidePet과 같은 자리',
  );
  for (const sex of SEXES)
    for (const hair of WARDROBE[sex].hair) {
      const person = avatarPerson({ ...DEFAULT_AVATARS[sex], hair });
      const drawn = new Set<string>();
      person.forEach((row, y) =>
        row.forEach((c, x) => {
          if (c) drawn.add(`${l.person.x + x},${l.person.y + y}`);
        }),
      );
      for (const spot of l.petSpots)
        for (const kind of petKinds) {
          const g = pet(kind);
          const at = petTopLeft(spot, g);
          g.forEach((row, y) =>
            row.forEach((c, x) => {
              if (c)
                assert.ok(
                  !drawn.has(`${at.x + x},${at.y + y}`),
                  `${sex} ${hair} ${kind} ${spot.side}`,
                );
            }),
          );
          // 펫 그림의 맨 아랫줄이 자리의 줄에 온다
          assert.equal(at.y + g.length - 1, spot.y);
        }
    }
});

// 이웃 방의 두 사람과 두 펫(펫마다 그림 크기가 달라 모든 펫)이 차지하는 칸
const visitBoxes = (l: RoomLayout) => [
  box(l.visit.guest, avatarPerson(DEFAULT_AVATARS.m)),
  box(l.visit.owner, avatarPerson(DEFAULT_AVATARS.m)),
  ...[l.visit.guestPet, l.visit.ownerPet].flatMap((spot) =>
    petKinds.map((kind) => box(petTopLeft(spot, pet(kind)), pet(kind))),
  ),
];

test('이웃 방의 손님·주인과 두 펫은 바닥 앞에 서고 화면 안에 있다', () => {
  for (const size of SIZES) {
    const l = roomLayout(size.w, size.h, size.top);
    for (const r of visitBoxes(l)) {
      assert.ok(r.y >= l.floorY, `${label(size)}: 벽에 걸린다`);
      assert.ok(inside(l, r), `${label(size)}: 화면 밖 ${JSON.stringify(r)}`);
    }
  }
});

test('이웃 방에서 손님은 문 쪽에, 주인은 그 오른쪽에 서고, 펫은 각자 바깥쪽이며 그려진 칸이 서로 겹치지 않는다', () => {
  const l = roomLayout(121, 238, 32);
  const { guest, owner, guestPet, ownerPet } = l.visit;
  assert.ok(guest.x + 24 <= owner.x, '손님이 주인 왼쪽');
  assert.deepEqual([guestPet.side, ownerPet.side], ['left', 'right']);
  for (const p of [guest, owner]) assert.equal(p.y, l.person.y, '같은 줄');
  const drawn = (g: Grid, at: { x: number; y: number }) => {
    const cells = new Set<string>();
    g.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c) cells.add(`${at.x + x},${at.y + y}`);
      }),
    );
    return cells;
  };
  const disjoint = (a: Set<string>, b: Set<string>, what: string) => {
    for (const c of a) assert.ok(!b.has(c), what);
  };
  for (const sex of SEXES)
    for (const hair of WARDROBE[sex].hair) {
      const person = avatarPerson({ ...DEFAULT_AVATARS[sex], hair });
      // 마주 보며 고개를 돌려도 머리 모양은 그대로다
      const left = drawn(
        avatarPerson({ ...DEFAULT_AVATARS[sex], hair }, undefined, 1),
        guest,
      );
      const right = drawn(
        avatarPerson({ ...DEFAULT_AVATARS[sex], hair }, undefined, -1),
        owner,
      );
      disjoint(left, right, `${sex} ${hair} 두 사람`);
      for (const kind of petKinds) {
        const g = pet(kind);
        const gp = drawn(g, petTopLeft(guestPet, g));
        const op = drawn(g, petTopLeft(ownerPet, g));
        for (const people of [left, right, drawn(person, guest)]) {
          disjoint(gp, people, `${sex} ${hair} ${kind} 손님 펫`);
          disjoint(op, people, `${sex} ${hair} ${kind} 주인 펫`);
        }
        // 펫 그림의 맨 아랫줄이 자리의 줄에 온다
        assert.equal(petTopLeft(guestPet, g).y + g.length - 1, guestPet.y);
        assert.equal(petTopLeft(ownerPet, g).y + g.length - 1, ownerPet.y);
      }
    }
});

test('물건 칸은 화면 안에 있고, 서로·병·캐릭터·펫 자리와 겹치지 않는다', () => {
  for (const size of SIZES) {
    const l = roomLayout(size.w, size.h, size.top);
    const slots = Object.entries(l.slots).flatMap(([kind, list]) =>
      list.map((slot, i) => ({ name: `${kind} ${i}`, slot })),
    );
    const taken = [
      box(l.person, avatarPerson(DEFAULT_AVATARS.m)),
      ...petBoxes(l),
      ...visitBoxes(l),
      { ...l.jar, w: JAR_W, h: JAR_H },
      ...l.fullJars.map((p) => box(p, miniJar())),
    ];
    for (const { name, slot } of slots) {
      assert.ok(inside(l, slot), `${label(size)} ${name}: 화면 밖`);
      for (const t of taken)
        assert.ok(!overlaps(slot, t), `${label(size)} ${name}: 겹친다`);
    }
    slots.forEach((a, i) =>
      slots
        .slice(i + 1)
        .forEach((b) =>
          assert.ok(!overlaps(a.slot, b.slot), `${a.name}·${b.name}`),
        ),
    );
  }
});

test('물건 칸은 그 종류 물건 그림과 크기가 같고, 가운데 폭이 같으면 칸 자리는 높이만큼만 옮겨진다', () => {
  const a = roomLayout(ROOM_CORE_W, 238, 32),
    b = roomLayout(ROOM_CORE_W, 260, 32);
  for (const kind of ROOM_ITEM_KINDS) {
    assert.equal(a.slots[kind].length, ROOM_ITEM_SLOTS[kind], kind);
    for (const slot of a.slots[kind])
      for (const stage of STAGES) {
        const g = roomItem(kind, stage);
        assert.deepEqual([slot.w, slot.h], [g[0].length, g.length], kind);
      }
  }
  const dy = b.floorY - a.floorY;
  assert.ok(dy > 0);
  for (const kind of Object.keys(a.slots) as (keyof RoomLayout['slots'])[])
    a.slots[kind].forEach((slot, i) =>
      assert.deepEqual(b.slots[kind][i], { ...slot, y: slot.y + dy }, kind),
    );
});

test('놓인 물건은 그 칸에 끝낸 날 수의 단계 그림으로 그리고, 칸 밖은 물건이 없을 때와 같다', () => {
  const l = roomLayout(ROOM_CORE_W + 8, 240, 32);
  const empty = roomBackground(l, 2);
  for (const kind of ROOM_ITEM_KINDS)
    l.slots[kind].forEach((at, slot) => {
      for (const days of [0, 1, 6, 7, 30, 100]) {
        const g = roomBackground(l, 2, [{ kind, slot, days }]);
        const art = roomItem(kind, itemStage(days));
        g.forEach((row, y) =>
          row.forEach((c, x) => {
            const ix = x - at.x,
              iy = y - at.y;
            const want = art[iy]?.[ix] ?? null;
            assert.equal(
              c,
              want ?? empty[y][x],
              `${kind} ${slot}번 칸 ${days}일 (${x}, ${y})`,
            );
          }),
        );
      }
    });
});

test('이 배치에 없는 종류나 칸의 물건은 그리지 않는다', () => {
  const l = roomLayout(ROOM_CORE_W, 240, 32);
  const items: PlacedItem[] = [
    { kind: 'lamp' as RoomItemKind, slot: 0, days: 3 },
    { kind: 'frame', slot: l.slots.frame.length, days: 3 },
  ];
  assert.deepEqual(roomBackground(l, 0, items), roomBackground(l, 0));
});

test('반짝일 별은 둘레 한 칸까지 창밖 하늘이라 반짝임이 창틀·달을 덮지 않는다', () => {
  const t = twinkle();
  for (const size of SIZES) {
    const l = roomLayout(size.w, size.h, size.top);
    const g = roomBackground(l, 0);
    assert.ok(l.twinkles.length > 0);
    for (const s of l.twinkles)
      t.forEach((row, y) =>
        row.forEach((c, x) => {
          const cell = g[s.y - 1 + y][s.x - 1 + x];
          const want = x === 1 && y === 1 ? '#ffffff' : SKY;
          if (c || (x === 1 && y === 1))
            assert.equal(cell, want, `${label(size)} 별 ${s.x},${s.y}`);
        }),
      );
  }
});

// 빈 병과 색이 다른 칸(별이 든 칸)
const starCells = (g: Grid, empty: Grid) =>
  new Set(
    g.flatMap((row, y) =>
      row.flatMap((c, x) => (c !== empty[y][x] ? [`${x},${y}`] : [])),
    ),
  );

test('유리병 별은 하나씩 유리 안에 들고, 먼저 든 별과 겹치거나 옆으로 붙지 않는다', () => {
  const empty = glassJar();
  const glass = new Set(['#e6f4ff38', '#bfe0ff99', '#ffffff']);
  assert.deepEqual(starJar(0), empty);
  let before = new Set<string>();
  for (let n = 1; n <= JAR_CAPACITY; n++) {
    const now = starCells(starJar(n), empty);
    const added = [...now].filter((cell) => !before.has(cell));
    // 먼저 든 별과 완전히 겹치면 새 칸이 없고, 조금 겹치면 아래에서 붙은 칸으로 걸린다
    assert.ok(added.length > 0, `${n}번째 별이 보이지 않는다`);
    for (const cell of added) {
      const [x, y] = cell.split(',').map(Number);
      assert.ok(glass.has(empty[y][x] ?? ''), `${n}번째 별이 유리 밖 ${cell}`);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        assert.ok(
          !before.has(`${x + dx},${y + dy}`),
          `${n}번째 별이 먼저 든 별에 붙는다 ${cell}`,
        );
    }
    before = now;
  }
});

test('앱 유리병은 줄마다 좌우 끝이 가운데에서 같은 거리에 있다', () => {
  glassJar().forEach((row, y) => {
    const filled = row.flatMap((c, x) => (c ? [x] : []));
    if (filled.length === 0) return;
    assert.equal(
      filled[0] + filled[filled.length - 1],
      JAR_W - 1,
      `${y}줄 ${filled[0]}~${filled[filled.length - 1]}`,
    );
  });
});

test('유리병은 가득 찬 수보다 많은 별을 주어도 가득 찬 병과 같고, 유리 반짝임은 별 위에 남는다', () => {
  const full = starJar(JAR_CAPACITY);
  assert.deepEqual(starJar(JAR_CAPACITY + 5), full);
  const empty = glassJar();
  empty.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === '#ffffff') assert.equal(full[y][x], c, `${x},${y}`);
    }),
  );
});

test('떨어지는 별은 병목에서 쌓일 자리 바로 위까지 점점 빠르게 내려오고, 매 장 유리 안에만 보인다', () => {
  const empty = glassJar();
  const glass = new Set(['#e6f4ff38', '#bfe0ff99', '#ffffff']);
  for (let n = 0; n < JAR_CAPACITY; n++) {
    const path = starFall(n);
    const landed = starCells(starJar(n + 1), starJar(n));
    const landY = Math.min(...[...landed].map((c) => Number(c.split(',')[1])));
    assert.ok(path.length >= 2, `${n}번째 별의 장 수`);
    assert.deepEqual(path[0], [8, 1], `${n}번째 별은 병목에서 시작한다`);
    let step = 0;
    path.forEach(([, y], i) => {
      assert.ok(y < landY, `${n}번째 별 ${i}번째 장이 쌓일 자리보다 아래`);
      if (i === 0) return;
      const now = y - path[i - 1][1];
      assert.ok(now >= step && now > 0, `${n}번째 별이 느려졌다`);
      step = now;
    });
    // 네 장 이상 떨어지면 마지막 걸음이 첫 걸음보다 크다
    if (path.length >= 4)
      assert.ok(
        step > path[1][1] - path[0][1],
        `${n}번째 별이 빨라지지 않는다`,
      );
    for (const fall of path) {
      const drawn = starCells(starJar(n, fall), starJar(n));
      assert.ok(drawn.size > 0, `${n}번째 별 ${fall} 장에 별이 보이지 않는다`);
      for (const cell of drawn) {
        const [x, y] = cell.split(',').map(Number);
        assert.ok(
          glass.has(empty[y][x] ?? ''),
          `${n}번째 별이 유리 밖 ${cell}`,
        );
      }
    }
  }
  // 가득 찬 병에는 더 떨어질 별이 없다
  assert.deepEqual(starFall(JAR_CAPACITY), []);
  assert.deepEqual(starJar(JAR_CAPACITY, [8, 1]), starJar(JAR_CAPACITY));
});

test('설정 톱니바퀴는 13×13칸에 위아래·좌우가 대칭이고 가운데가 비어 있다', () => {
  const g = gear();
  assert.equal(g.length, 13);
  g.forEach((row, y) => {
    assert.equal(row.length, 13, `${y}줄 폭`);
    assert.deepEqual(row, [...row].reverse(), `${y}줄 좌우`);
    assert.deepEqual(row, g[12 - y], `${y}줄 위아래`);
    for (const c of row) assert.notEqual(c, MISSING, `${y}줄 빠진 색`);
  });
  assert.equal(g[6][6], null);
});

test('소식 편지는 13×10칸에 좌우가 대칭이고, 덮개 선만 비어 있고 테두리는 채워져 있다', () => {
  const g = letter();
  assert.equal(g.length, 10);
  g.forEach((row, y) => {
    assert.equal(row.length, 13, `${y}줄 폭`);
    assert.deepEqual(row, [...row].reverse(), `${y}줄 좌우`);
    for (const c of row) assert.notEqual(c, MISSING, `${y}줄 빠진 색`);
  });
  // 덮개 선은 위 모서리에서 가운데(6, 5)로 내려온다
  for (let y = 1; y <= 5; y++) assert.equal(g[y][y], null, `${y}줄 덮개`);
  assert.equal(g[5][6], null);
  const edge = (x: number, y: number) =>
    x === 0 || y === 0 || x === 12 || y === 9;
  g.forEach((row, y) =>
    row.forEach((c, x) => {
      if (edge(x, y)) assert.notEqual(c, null, `(${x}, ${y}) 테두리`);
    }),
  );
});

test('새 소식 점은 4×4칸에 모서리만 비운 한 색이다', () => {
  const g = newsDot();
  assert.equal(g.length, 4);
  const colors = new Set(g.flat().filter((c) => c !== null));
  assert.equal(colors.size, 1);
  assert.notEqual([...colors][0], MISSING);
  for (const [x, y] of [
    [0, 0],
    [3, 0],
    [0, 3],
    [3, 3],
  ])
    assert.equal(g[y][x], null);
  assert.equal(g.flat().filter((c) => c !== null).length, 12);
});

test('방명록 말풍선·놀러 옴 집·휴지통·친구 두 사람·자물쇠는 정한 크기에 빠진 색이 없고, 집·휴지통·자물쇠는 좌우가 대칭이다', () => {
  for (const [name, g, w, h] of [
    ['말풍선', guestbookIcon(), 10, 9],
    ['친구', friendIcon(), 12, 10],
    ['집', visitIcon(), 10, 9],
    ['휴지통', trashIcon(), 9, 10],
    ['자물쇠', lockIcon(), 9, 10],
  ] as const) {
    assert.equal(g.length, h, `${name} 높이`);
    g.forEach((row, y) => {
      assert.equal(row.length, w, `${name} ${y}줄 폭`);
      for (const c of row)
        assert.notEqual(c, MISSING, `${name} ${y}줄 빠진 색`);
    });
  }
  for (const g of [visitIcon(), trashIcon(), lockIcon()])
    g.forEach((row, y) =>
      assert.deepEqual(row, [...row].reverse(), `${y}줄 좌우`),
    );
  // 말풍선 꼬리는 왼쪽 아래로 나온다
  const bubble = guestbookIcon();
  assert.notEqual(bubble[7][3], null);
  assert.equal(bubble[7][7], null);
});

test('친구 두 사람은 뒤 보라·앞 크림이고, 앞사람 윤곽선이 두 사람을 갈라 두 색이 맞닿지 않는다', () => {
  const g = friendIcon();
  const BACK = '#9c8fe0';
  const FRONT = '#fff4dc';
  assert.ok(g.flat().includes(BACK));
  assert.ok(g.flat().includes(FRONT));
  g.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== FRONT) return;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        assert.notEqual(g[y + dy]?.[x + dx], BACK, `${x},${y}`);
    }),
  );
  // 앞사람이 오른쪽 아래에 있고, 두 사람이 겹치는 칸은 앞사람이 덮는다
  assert.equal(g[6][6], FRONT);
  assert.equal(g[9][4], null);
  assert.equal(g[0][11], null);
});

test('리본 끝 조각은 6×20칸 한 색이고, 바깥쪽 가운데만 4칸 깊이로 파이며, 오른쪽은 왼쪽을 뒤집은 것이다', () => {
  const left = ribbonEnd('left');
  const right = ribbonEnd('right');
  assert.equal(left.length, RIBBON_H);
  left.forEach((row, y) => {
    assert.equal(row.length, 6, `${y}줄 폭`);
    assert.deepEqual(right[y], [...row].reverse(), `${y}줄 뒤집기`);
    // 리본 가운데 상자와 맞닿는 안쪽 칸은 모두 채운다
    assert.equal(row[5], RIBBON_COLOR, `${y}줄 안쪽`);
    for (const c of row) assert.ok(c === null || c === RIBBON_COLOR);
  });
  // 위아래 끝 줄은 꽉 차고, 가운데 줄은 4칸이 빈다
  assert.equal(left[0][0], RIBBON_COLOR);
  assert.equal(left[RIBBON_H - 1][0], RIBBON_COLOR);
  assert.deepEqual(left[9].slice(0, 5), [null, null, null, null, RIBBON_COLOR]);
  assert.deepEqual(left[10], left[9]);
});

test('꾸미기 칸 테두리는 칸보다 사방 한 칸 크고, 둘레에만 어두운 점과 밝은 점을 번갈아 찍으며, 칸마다 서로 겹치지 않는다', () => {
  const l = roomLayout(ROOM_CORE_W, ROOM_MIN_H, 0);
  const slots = Object.values(l.slots).flat();
  for (const { w, h } of slots) {
    const g = slotOutline(w, h);
    assert.deepEqual([g[0].length, g.length], [w + 2, h + 2]);
    g.forEach((row, y) =>
      row.forEach((c, x) => {
        const edge = x === 0 || y === 0 || x === w + 1 || y === h + 1;
        if (!edge) assert.equal(c, null, `${w}×${h} 안 ${x},${y}`);
        else assert.equal(c, SLOT_LINE[(x + y) % 2], `${w}×${h} ${x},${y}`);
      }),
    );
  }
  assert.notEqual(SLOT_LINE[0], SLOT_LINE[1]);
  const grown = slots.map((r) => ({
    x: r.x - 1,
    y: r.y - 1,
    w: r.w + 2,
    h: r.h + 2,
  }));
  grown.forEach((a, i) =>
    grown
      .slice(i + 1)
      .forEach((b) => assert.ok(!overlaps(a, b), `${i}번 칸 테두리 겹침`)),
  );
});

test('머리 위 하트는 7×6칸에 빠진 색이 없고, 윤곽선 안쪽이 편지함 하트와 같다', () => {
  const g = heart();
  assert.deepEqual([g[0].length, g.length], [7, 6]);
  assert.ok(g.flat().every((c) => c !== MISSING));
  // 다 자란 편지함 위 (5, 1)에 뜨는 하트 5×4
  const mail = roomItem('mailbox', 4);
  const inner = (grid: Grid, x: number, y: number) =>
    grid.slice(y, y + 4).map((row) => row.slice(x, x + 5));
  assert.deepEqual(inner(g, 1, 1), inner(mail, 5, 1));
  // 하트 칸 둘레는 윤곽선이다
  assert.ok(g[0].some((c) => c !== null));
  assert.ok(g[5].some((c) => c !== null));
});

test('말풍선 꼬리는 상자 안쪽 줄과 테두리 줄의 가운데 세 칸을 흰색으로 열고 양끝은 비우며, 왼쪽 꼬리는 아래 꼬리를 돌린 모양이다', () => {
  const down = bubbleTail('down'),
    left = bubbleTail('left');
  assert.deepEqual([down[0].length, down.length], [5, 4]);
  assert.deepEqual([left[0].length, left.length], [4, 5]);
  const open = [null, BUBBLE.fill, BUBBLE.fill, BUBBLE.fill, null];
  assert.deepEqual(down[0], open);
  assert.deepEqual(down[1], open);
  // 왼쪽 꼬리의 (x, y)는 아래 꼬리의 (y, 거꾸로 센 x)다
  left.forEach((row, y) =>
    row.forEach((c, x) => assert.equal(c, down[3 - x][y], `${x},${y}`)),
  );
  // 상자 밖으로 나오는 흰 칸은 한 칸이다
  assert.deepEqual(
    down.slice(2).map((row) => row.filter((c) => c === BUBBLE.fill).length),
    [1, 0],
  );
  for (const c of [...down.flat(), ...left.flat()])
    assert.ok(c === null || c === BUBBLE.ink || c === BUBBLE.fill);
});
