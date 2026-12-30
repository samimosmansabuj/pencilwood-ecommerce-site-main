const PL_ROWS = 5;
let PL_PER_PAGE = PL_ROWS * 4;
const PL_SORTS = {
    popularity: "last_update",
    "price-low-high": "price_low",
    "price-high-low": "price_high",
    newest: "newest"
};
let PL_TREE = [];
let PL_REQ = 0;
let PL_FLAT = {};
let PL_VIEWED_CATEGORY = "";

function plFlatten(nodes, parents = [], out = {}) {
    nodes.forEach(n => {
        out[n.id] = { node: n, path: [...parents, n] };
        plFlatten(n.children || [], [...parents, n], out);
    });
    return out;
}

function plResolve(raw) {
    if (!raw) return "";
    const nodes = Object.values(PL_FLAT);
    const hit = nodes.find(x => x.node.slug === raw) || nodes.find(x => String(x.node.id) === raw);
    return hit ? String(hit.node.id) : "";
}

function plState() {
    const p = new URLSearchParams(window.location.search);
    return {
        category: plResolve(p.get("category")),
        page: Math.max(1, parseInt(p.get("page"), 10) || 1),
        sort: p.get("sort") || "popularity",
        search: p.get("search") || ""
    };
}

function plUrl(state) {
    const p = new URLSearchParams();
    if (state.search) p.set("search", state.search);
    const cat = PL_FLAT[state.category];
    if (cat) p.set("category", cat.node.slug || cat.node.id);
    if (state.sort && state.sort !== "popularity") p.set("sort", state.sort);
    if (state.page > 1) p.set("page", state.page);
    const q = p.toString();
    return PWChannel.url("/product-list" + (q ? "?" + q : ""));
}

function plGo(state, push = true) {
    if (push) history.pushState(null, "", plUrl(state));
    plLoad();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

let PL_OPEN = new Set();

function plRenderCategories(state) {
    const box = document.getElementById("catTree");
    if (!box) return;
    const sel = PL_FLAT[state.category];
    if (sel) sel.path.forEach(n => PL_OPEN.add(n.id));

    const node = n => {
        const kids = n.children || [];
        const open = PL_OPEN.has(n.id);
        const active = String(n.id) === state.category;
        return `<div class="cs-node${open ? " open" : ""}">
            <div class="cs-row${active ? " active" : ""}">
                <a class="cs-name" href="${plUrl({ ...state, category: n.id, page: 1 })}" data-cat="${n.id}">${escapeHtml(n.name)}</a>
                ${kids.length ? `<button class="cs-arrow" data-toggle="${n.id}" aria-label="Toggle"><i class="fa fa-angle-down"></i></button>` : ""}
            </div>
            ${kids.length ? `<div class="cs-children">${kids.map(node).join("")}</div>` : ""}
        </div>`;
    };

    box.innerHTML =
        `<div class="cs-row${state.category ? "" : " active"}"><a class="cs-name" href="${plUrl({ ...state, category: "", page: 1 })}" data-cat="">All Products</a></div>` +
        PL_TREE.map(node).join("");
}

function plSidebar(open) {
    document.getElementById("catSidebar")?.classList.toggle("open", open);
    document.getElementById("catOverlay")?.classList.toggle("open", open);
}

function plRenderPagination(page, totalPages) {
    const box = document.getElementById("pagination");
    if (!box) return;
    if (totalPages <= 1) { box.innerHTML = ""; return; }

    const pages = [];
    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || Math.abs(i - page) <= 2) pages.push(i);
        else if (pages[pages.length - 1] !== "…") pages.push("…");
    }
    const btn = (label, target, disabled, active) =>
        `<button data-page="${target}" class="${active ? "active" : ""}" ${disabled ? "disabled" : ""}>${label}</button>`;

    box.innerHTML =
        btn("‹ Prev", page - 1, page === 1) +
        pages.map(p => p === "…" ? `<span>…</span>` : btn(p, p, false, p === page)).join("") +
        btn("Next ›", page + 1, page === totalPages);
}

function plColumns() {
    const grid = document.getElementById("productsGrid");
    return grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 4;
}

async function plLoad() {
    const grid = document.getElementById("productsGrid");
    const total = document.getElementById("totalProducts");
    if (!grid) return;
    PL_PER_PAGE = plColumns() * PL_ROWS;

    const state = plState();
    const sortSelect = document.getElementById("sortBy");
    if (sortSelect) sortSelect.value = state.sort;
    plRenderCategories(state);

    const params = new URLSearchParams({
        page: state.page,
        page_size: PL_PER_PAGE,
        sort: PL_SORTS[state.sort] || "last_update"
    });
    if (state.category) params.set("category", state.category);
    if (state.search) params.set("search", state.search);

    const req = ++PL_REQ;
    grid.style.opacity = ".5";

    try {
        const res = await fetch(`${API_BASE}/api/ecom/products/?${params}`);
        if (res.status === 404 && state.page > 1) {
            return plGo({ ...state, page: 1 }, false);
        }
        const data = await res.json();
        if (req !== PL_REQ) return;

        const products = data?.results?.data || data?.data || [];
        const count = data?.count ?? products.length;
        const totalPages = Math.max(1, Math.ceil(count / PL_PER_PAGE));

        ALL_PRODUCTS = products;
        filteredProducts = products;
        renderProducts(products);
        plRenderPagination(state.page, totalPages);

        const cat = PL_FLAT[state.category];
        if (res.ok && state.category !== PL_VIEWED_CATEGORY) {
            PL_VIEWED_CATEGORY = state.category;
            if (cat) window.trackEvent?.("category_view", { category_id: cat.node.id, category_slug: cat.node.slug, category_name: cat.node.name });
        }
        if (total) total.textContent = `${cat ? cat.node.name + " · " : ""}${count} Products`;
    } catch (err) {
        console.error("LOAD PRODUCTS ERROR:", err);
        grid.innerHTML = `<p style="color:red">Failed to load products</p>`;
    } finally {
        grid.style.opacity = "";
        if (typeof window.hideLoader === "function") window.hideLoader();
    }
}

function applyFilters() {
    const sort = document.getElementById("sortBy")?.value || "popularity";
    plGo({ ...plState(), sort, page: 1 });
}

async function loadProducts() {
    try {
        const res = await fetch(`${API_BASE}/api/ecom/categories/`);
        const json = await res.json();
        PL_TREE = json?.status ? (json.data || []) : [];
    } catch (err) {
        PL_TREE = [];
    }
    PL_FLAT = plFlatten(PL_TREE);
    const openCats = new URLSearchParams(location.search).has("cats");
    history.replaceState(null, "", plUrl(plState()));

    document.addEventListener("click", e => {
        const toggle = e.target.closest("#catTree .cs-arrow");
        if (toggle) {
            const id = Number(toggle.dataset.toggle);
            PL_OPEN.has(id) ? PL_OPEN.delete(id) : PL_OPEN.add(id);
            return toggle.closest(".cs-node").classList.toggle("open");
        }
        const name = e.target.closest("#catTree .cs-name");
        if (name) {
            e.preventDefault();
            plSidebar(false);
            return plGo({ ...plState(), category: name.dataset.cat, page: 1 });
        }
        if (e.target.closest("#catOverlay, #catClose")) return plSidebar(false);
        if (e.target.closest("[data-open-cats]")) {
            e.preventDefault();
            if (typeof closeDrw === "function") closeDrw();
            return plSidebar(true);
        }
        const btn = e.target.closest("#pagination button[data-page]");
        if (btn && !btn.disabled) plGo({ ...plState(), page: Number(btn.dataset.page) });
    });
    window.addEventListener("popstate", plLoad);
    let cols = plColumns();
    window.addEventListener("resize", () => {
        const now = plColumns();
        if (now !== cols) { cols = now; plLoad(); }
    });

    if (openCats && window.innerWidth <= 992) plSidebar(true);
    plLoad();
}