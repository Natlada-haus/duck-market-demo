(() => {
  const ITEMS = {
    mango:  { id: "mango",  name: "มะม่วง",   price: 20, img: "assets/img/item-mango.jpg" },
    banana: { id: "banana", name: "กล้วย",    price: 15, img: "assets/img/item-banana.jpg" },
    greens: { id: "greens", name: "ผักบุ้ง",  price: 10, img: "assets/img/item-greens.jpg" },
    tomato: { id: "tomato", name: "มะเขือเทศ", price: 15, img: "assets/img/item-tomato.jpg" },
    egg:    { id: "egg",    name: "ไข่",      price: 10, img: "assets/img/item-egg.jpg" },
    bun:    { id: "bun",    name: "ขนมปัง",   price: 15, img: "assets/img/item-bun.jpg" },
  };
  const CUSTOMERS = [
    { name: "น้องเมฆ", wants: ["mango", "greens"], pay: 50 },
    { name: "คุณส้ม", wants: ["bun", "egg"],     pay: 50 },
    { name: "พี่ไผ่", wants: ["banana", "tomato"], pay: 100 },
  ];
  const DENOMS = [1, 5, 10, 20, 50, 100];
  const CRATE = ["mango", "banana", "greens", "tomato", "egg", "bun"];

  const $ = (id) => document.getElementById(id);
  const baht = (n) => "฿ " + n;

  let state;

  function fresh() {
    return {
      step: "title",
      baht: 0,
      customer: 0,
      handed: [],
      shelf: { mango: 1, banana: 0, greens: 0, tomato: 1, egg: 0, bun: 1 },
      cratePick: null,
      tillGiven: 0,
      eventShown: false,
      served: 0,
      startedAt: 0,
    };
  }

  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === id));
  }

  function toast(msg, ms = 2200) {
    const el = $("event-toast");
    el.textContent = msg;
    el.classList.remove("hide");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hide"), ms);
  }

  function startDay() {
    state = fresh();
    state.step = "shutter";
    state.startedAt = Date.now();
    $("hud-baht").textContent = baht(0);
    $("hud-phase").textContent = "เช้า";
    $("shutter").classList.remove("up");
    $("btn-open-shutter").classList.remove("hide");
    $("order-card").classList.add("hide");
    $("play-dock").classList.add("hide");
    show("scr-shop");
  }

  function openShop() {
    $("shutter").classList.add("up");
    $("btn-open-shutter").classList.add("hide");
    setTimeout(() => {
      state.step = "shop";
      $("play-dock").classList.remove("hide");
      renderShelf();
      renderCrate();
      beginCustomer();
    }, 700);
  }

  function beginCustomer() {
    const c = CUSTOMERS[state.customer];
    state.handed = [];
    $("order-who").textContent = c.name + " อยากได้";
    $("order-hint").textContent = "ถ้าชั้นว่าง ให้เติมจากลังก่อน แล้วแตะสินค้าให้ลูกค้า";
    $("order-card").classList.remove("hide");
    renderWants();
    renderShelf();
    if (!state.eventShown && state.customer === 1) {
      state.eventShown = true;
      $("hud-phase").textContent = "สาย";
      toast("สายแล้ว  ·  ฝนพรำข้างนอก แต่ร้านยังอบอุ่น");
    }
  }

  function renderWants() {
    const c = CUSTOMERS[state.customer];
    $("order-wants").innerHTML = c.wants.map((id) => {
      const it = ITEMS[id];
      const got = state.handed.includes(id) ? " got" : "";
      return `<div class="want${got}"><img src="${it.img}" alt=""><span>${it.name}</span></div>`;
    }).join("");
  }

  function renderShelf() {
    $("shelf").innerHTML = Object.keys(ITEMS).map((id) => {
      const it = ITEMS[id];
      const n = state.shelf[id] || 0;
      const empty = n <= 0;
      return `<button type="button" class="slot ${empty ? "empty" : "stocked"}" data-shelf="${id}">
        <img src="${it.img}" alt="">
        <span>${it.name}</span>
        <span>${empty ? "ว่าง" : "× " + n}</span>
      </button>`;
    }).join("");
  }

  function renderCrate() {
    $("crate").innerHTML = CRATE.map((id) => {
      const it = ITEMS[id];
      return `<button type="button" class="crate-item" draggable="true" data-crate="${id}">
        <img src="${it.img}" alt="">
        <span>${it.name}</span>
      </button>`;
    }).join("");
  }

  function stock(id) {
    state.shelf[id] = (state.shelf[id] || 0) + 1;
    state.cratePick = null;
    renderShelf();
    clearCrateSel();
  }

  function clearCrateSel() {
    document.querySelectorAll(".crate-item").forEach((el) => el.classList.remove("selected"));
  }

  function handItem(id) {
    const c = CUSTOMERS[state.customer];
    if (!c.wants.includes(id) || state.handed.includes(id)) return false;
    if ((state.shelf[id] || 0) <= 0) return false;
    state.shelf[id] -= 1;
    state.handed.push(id);
    renderWants();
    renderShelf();
    if (c.wants.every((w) => state.handed.includes(w))) {
      $("order-hint").textContent = "ได้ครบแล้ว  ·  ไปคิดเงินที่ลิ้นชัก";
      setTimeout(openTill, 450);
    }
    return true;
  }

  function openTill() {
    const c = CUSTOMERS[state.customer];
    const total = c.wants.reduce((s, id) => s + ITEMS[id].price, 0);
    state.tillTotal = total;
    state.tillPaid = c.pay;
    state.tillNeed = c.pay - total;
    state.tillGiven = 0;
    $("till-who").textContent = c.name + " จ่ายมา " + baht(c.pay);
    $("till-total").textContent = baht(total);
    $("till-paid").textContent = baht(c.pay);
    $("till-change").textContent = baht(state.tillNeed);
    $("till-need").textContent = "ทอน  " + baht(state.tillNeed);
    $("till-given").textContent = baht(0);
    $("btn-till-ok").disabled = true;
    $("denoms").innerHTML = DENOMS.map((n) =>
      `<button type="button" class="denom" data-baht="${n}">${baht(n)}</button>`
    ).join("");
    show("scr-till");
  }

  function addChange(n) {
    state.tillGiven += n;
    $("till-given").textContent = baht(state.tillGiven);
    $("btn-till-ok").disabled = state.tillGiven !== state.tillNeed;
  }

  function finishTill() {
    if (state.tillGiven !== state.tillNeed) return;
    state.baht += state.tillTotal;
    state.served += 1;
    $("hud-baht").textContent = baht(state.baht);
    toast("กระดิ่งดัง ding  ·  ได้ถุงกระดาษแล้ว");
    show("scr-shop");
    $("order-card").classList.add("hide");
    setTimeout(() => {
      state.customer += 1;
      if (state.customer >= CUSTOMERS.length) closeDay();
      else beginCustomer();
    }, 900);
  }

  function closeDay() {
    $("hud-phase").textContent = "เย็น";
    $("shutter").classList.remove("up");
    setTimeout(() => {
      const mins = Math.max(1, Math.round((Date.now() - state.startedAt) / 60000));
      $("day-stats").innerHTML = [
        ["ลูกค้า", state.served + " คน"],
        ["รายได้", baht(state.baht)],
        ["เวลาในร้าน", "ไม่จับเวลา · เล่นตามสบาย"],
      ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join("");
      show("scr-day");
    }, 700);
  }

  // events
  $("btn-start").addEventListener("click", startDay);
  $("btn-replay").addEventListener("click", () => {
    show("scr-title");
  });
  $("btn-open-shutter").addEventListener("click", openShop);

  $("crate").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-crate]");
    if (!btn) return;
    state.cratePick = btn.dataset.crate;
    clearCrateSel();
    btn.classList.add("selected");
  });
  $("crate").addEventListener("dragstart", (e) => {
    const btn = e.target.closest("[data-crate]");
    if (!btn) return;
    state.cratePick = btn.dataset.crate;
    e.dataTransfer.setData("text/plain", btn.dataset.crate);
    e.dataTransfer.effectAllowed = "copy";
  });
  $("shelf").addEventListener("dragover", (e) => {
    if (e.target.closest("[data-shelf]")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  });
  $("shelf").addEventListener("drop", (e) => {
    const slot = e.target.closest("[data-shelf]");
    if (!slot) return;
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || state.cratePick;
    if (id && id === slot.dataset.shelf) stock(id);
  });
  $("shelf").addEventListener("click", (e) => {
    const slot = e.target.closest("[data-shelf]");
    if (!slot) return;
    const id = slot.dataset.shelf;
    if (state.cratePick === id) {
      stock(id);
      return;
    }
    handItem(id);
  });

  $("denoms").addEventListener("click", (e) => {
    const b = e.target.closest("[data-baht]");
    if (b) addChange(Number(b.dataset.baht));
  });
  $("btn-till-reset").addEventListener("click", () => {
    state.tillGiven = 0;
    $("till-given").textContent = baht(0);
    $("btn-till-ok").disabled = true;
  });
  $("btn-till-ok").addEventListener("click", finishTill);
})();
