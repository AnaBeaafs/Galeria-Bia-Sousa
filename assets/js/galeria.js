/* Galeria Virtual — Cliente (Firestore + Storage URLs) */
(function () {
  "use strict";

  var $ = function (s, ctx) { return (ctx || document).querySelector(s); };
  var $$ = function (s, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(s)); };

  var galeria = null;
  var midiasFiltradas = [];
  var indiceLB = 0;
  var filtroTipo = "";      // "" | "foto" | "video"
  var filtroCat = "";       // "" | categoriaId | "favoritas"
  var favoritos = [];

  function getSlug() {
    var params = new URLSearchParams(window.location.search);
    if (params.get("slug")) return params.get("slug");
    var parts = window.location.pathname.split("/").filter(Boolean);
    var idx = parts.indexOf("g");
    if (idx >= 0 && parts[idx + 1]) return parts[idx + 1].replace(".html", "");
    return null;
  }

  function formatarData(str) {
    if (!str) return "";
    try {
      return new Date(str + "T12:00:00").toLocaleDateString("pt-BR", {
        day: "2-digit", month: "long", year: "numeric"
      });
    } catch (e) { return str; }
  }

  function esc(s) {
    var d = document.createElement("div");
    d.textContent = s || "";
    return d.innerHTML;
  }

  function favKey() {
    return "gv_favs_" + (galeria && galeria.slug ? galeria.slug : "global");
  }

  function carregarFavs() {
    try { favoritos = JSON.parse(localStorage.getItem(favKey()) || "[]"); }
    catch (e) { favoritos = []; }
  }

  function salvarFavs() {
    localStorage.setItem(favKey(), JSON.stringify(favoritos));
  }

  function isFav(id) { return favoritos.indexOf(id) !== -1; }

  function toggleFav(id) {
    var i = favoritos.indexOf(id);
    if (i === -1) favoritos.push(id);
    else favoritos.splice(i, 1);
    salvarFavs();
  }

  function mostrarErro() {
    var main = $("main") || document.body;
    main.innerHTML =
      '<div class="empty-state" style="min-height:70vh;display:flex;flex-direction:column;align-items:center;justify-content:center">' +
      '<h3>Galeria não encontrada</h3>' +
      '<p>Link incorreto ou galeria removida.</p></div>';
  }

  async function carregarGaleria(slug) {
    if (typeof db !== "undefined" && db) {
      try {
        var snap = await db.collection(COL_GALERIAS).where("slug", "==", slug).limit(1).get();
        if (!snap.empty) {
          var doc = snap.docs[0];
          return Object.assign({ id: doc.id }, doc.data());
        }
      } catch (e) {
        console.warn("Firestore:", e);
      }
    }
    // Fallback JSON local
    try {
      var res = await fetch("../data/galerias.json");
      var lista = await res.json();
      return lista.find(function (g) { return g.slug === slug; }) || null;
    } catch (e) {
      return null;
    }
  }

  function todasMidias() {
    return (galeria && galeria.midias) ? galeria.midias.slice() : [];
  }

  function filtrar() {
    var lista = todasMidias();

    if (filtroTipo) {
      lista = lista.filter(function (m) { return m.tipo === filtroTipo; });
    }

    if (filtroCat === "favoritas") {
      lista = lista.filter(function (m) { return isFav(m.id); });
    } else if (filtroCat) {
      lista = lista.filter(function (m) {
        return m.categoria === filtroCat || (m.categorias && m.categorias.indexOf(filtroCat) !== -1);
      });
    }

    // Ordenar por ordem se existir
    lista.sort(function (a, b) {
      return (a.ordem || 0) - (b.ordem || 0);
    });

    midiasFiltradas = lista;
    renderGrid();
  }

  function renderHero() {
    var hero = $(".hero");
    if (!hero) return;
    var img = hero.querySelector(".hero-img");
    if (img && galeria.capa) {
      img.src = galeria.capa;
      img.alt = galeria.nome || "";
      img.onload = function () { img.classList.add("carregada"); };
    }
    if ($(".hero-data")) $(".hero-data").textContent = formatarData(galeria.data_evento);
    if ($(".hero-titulo")) $(".hero-titulo").textContent = galeria.nome || "";
    if ($(".hero-cliente")) $(".hero-cliente").textContent = galeria.cliente || "";
    if ($(".hero-mensagem")) {
      if (galeria.mensagem) {
        $(".hero-mensagem").textContent = galeria.mensagem;
        $(".hero-mensagem").style.display = "";
      } else {
        $(".hero-mensagem").style.display = "none";
      }
    }
    document.title = (galeria.nome || "Galeria") + " — Bia Sousa";
  }

  function renderCategorias() {
    var wrap = $(".categorias");
    if (!wrap) return;

    var html = '<button type="button" class="cat-btn' + (filtroCat === "" ? " ativo" : "") + '" data-cat="">Todas</button>';
    html += '<button type="button" class="cat-btn' + (filtroCat === "favoritas" ? " ativo" : "") + '" data-cat="favoritas">★ Favoritas</button>';

    if (galeria.tem_categorias && galeria.categorias && galeria.categorias.length) {
      var cats = galeria.categorias.slice().sort(function (a, b) {
        return (a.ordem || 0) - (b.ordem || 0);
      });
      cats.forEach(function (c) {
        html += '<button type="button" class="cat-btn' + (filtroCat === c.id ? " ativo" : "") + '" data-cat="' + esc(c.id) + '">' + esc(c.nome) + '</button>';
      });
    }
    wrap.innerHTML = html;
  }

  function renderGrid() {
    var grid = $("#grid-media");
    if (!grid) return;

    var cont = $(".contador-num");
    if (cont) {
      var total = midiasFiltradas.length;
      var fotos = midiasFiltradas.filter(function (m) { return m.tipo === "foto"; }).length;
      var videos = midiasFiltradas.filter(function (m) { return m.tipo === "video"; }).length;
      cont.textContent = total + " item" + (total !== 1 ? "s" : "") +
        (fotos || videos ? " · " + fotos + " foto" + (fotos !== 1 ? "s" : "") + " · " + videos + " vídeo" + (videos !== 1 ? "s" : "") : "");
    }

    if (!midiasFiltradas.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><h3>Nenhuma mídia encontrada</h3><p>Tente outro filtro.</p></div>';
      return;
    }

    grid.innerHTML = midiasFiltradas.map(function (m, i) {
      var isVideo = m.tipo === "video";
      var thumb = m.thumb || m.url;
      return (
        '<div class="grid-item" data-idx="' + i + '" data-id="' + esc(m.id) + '">' +
          (isVideo
            ? '<video src="' + esc(m.url) + '" muted preload="metadata"></video>' +
              '<div class="badge-video">▶ Vídeo</div>'
            : '<img src="' + esc(thumb) + '" alt="" loading="lazy" />') +
          '<button type="button" class="btn-fav' + (isFav(m.id) ? " ativo" : "") + '" data-fav="' + esc(m.id) + '" aria-label="Favoritar">' +
            (isFav(m.id) ? "♥" : "♡") +
          '</button>' +
        '</div>'
      );
    }).join("");
  }

  // Lightbox
  function abrirLB(idx) {
    indiceLB = idx;
    var lb = $(".lightbox");
    if (!lb) return;
    lb.classList.add("aberto");
    document.body.style.overflow = "hidden";
    atualizarLB();
  }

  function fecharLB() {
    var lb = $(".lightbox");
    if (!lb) return;
    lb.classList.remove("aberto");
    document.body.style.overflow = "";
    var vid = $(".lb-video");
    if (vid) { vid.pause(); vid.removeAttribute("src"); }
  }

  function atualizarLB() {
    var m = midiasFiltradas[indiceLB];
    if (!m) return;

    var img = $(".lb-img");
    var vid = $(".lb-video");
    var cont = $(".lb-contador");

    if (cont) cont.textContent = (indiceLB + 1) + " / " + midiasFiltradas.length;

    if (m.tipo === "video") {
      if (img) img.style.display = "none";
      if (vid) {
        vid.style.display = "block";
        vid.src = m.url;
        vid.load();
      }
    } else {
      if (vid) { vid.pause(); vid.style.display = "none"; vid.removeAttribute("src"); }
      if (img) {
        img.style.display = "block";
        img.src = m.url;
        img.alt = m.nome || "";
      }
    }
  }

  function bindEventos() {
    // Tabs tipo
    $$(".tab-tipo").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".tab-tipo").forEach(function (b) { b.classList.remove("ativo"); });
        btn.classList.add("ativo");
        filtroTipo = btn.getAttribute("data-tipo") || "";
        filtrar();
      });
    });

    // Categorias (delegação)
    document.addEventListener("click", function (e) {
      var catBtn = e.target.closest(".cat-btn");
      if (catBtn) {
        filtroCat = catBtn.getAttribute("data-cat") || "";
        renderCategorias();
        filtrar();
        return;
      }

      var favBtn = e.target.closest("[data-fav]");
      if (favBtn) {
        e.stopPropagation();
        var id = favBtn.getAttribute("data-fav");
        toggleFav(id);
        favBtn.classList.toggle("ativo");
        favBtn.textContent = isFav(id) ? "♥" : "♡";
        if (filtroCat === "favoritas") filtrar();
        return;
      }

      var item = e.target.closest(".grid-item");
      if (item) {
        var idx = parseInt(item.getAttribute("data-idx"), 10);
        if (!isNaN(idx)) abrirLB(idx);
      }
    });

    // Lightbox controls
    $(".lb-fechar") && $(".lb-fechar").addEventListener("click", fecharLB);
    $(".lb-prev") && $(".lb-prev").addEventListener("click", function () {
      indiceLB = (indiceLB - 1 + midiasFiltradas.length) % midiasFiltradas.length;
      atualizarLB();
    });
    $(".lb-next") && $(".lb-next").addEventListener("click", function () {
      indiceLB = (indiceLB + 1) % midiasFiltradas.length;
      atualizarLB();
    });

    document.addEventListener("keydown", function (e) {
      if (!$(".lightbox.aberto")) return;
      if (e.key === "Escape") fecharLB();
      if (e.key === "ArrowLeft") $(".lb-prev") && $(".lb-prev").click();
      if (e.key === "ArrowRight") $(".lb-next") && $(".lb-next").click();
    });

    // Share
    $(".btn-share") && $(".btn-share").addEventListener("click", function () {
      var url = window.location.href;
      if (navigator.share) {
        navigator.share({ title: galeria.nome || "Galeria", url: url }).catch(function () {});
      } else {
        navigator.clipboard.writeText(url).then(function () {
          alert("Link copiado!");
        });
      }
    });

    $(".lb-share") && $(".lb-share").addEventListener("click", function () {
      var m = midiasFiltradas[indiceLB];
      if (!m) return;
      if (navigator.share) {
        navigator.share({ title: galeria.nome, url: m.url }).catch(function () {});
      } else {
        navigator.clipboard.writeText(m.url).then(function () { alert("Link da mídia copiado!"); });
      }
    });

    $(".lb-download") && $(".lb-download").addEventListener("click", function () {
      var m = midiasFiltradas[indiceLB];
      if (!m) return;
      var a = document.createElement("a");
      a.href = m.url;
      a.download = (m.nome || "midia") + (m.tipo === "video" ? ".mp4" : ".jpg");
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  async function init() {
    var slug = getSlug();
    if (!slug) return mostrarErro();
    galeria = await carregarGaleria(slug);
    if (!galeria) return mostrarErro();

    // Normalizar: se ainda tiver "fotos" antigo, converter
    if (!galeria.midias && galeria.fotos) {
      galeria.midias = (galeria.fotos || []).map(function (f) {
        return {
          id: f.id || ("f_" + Math.random().toString(36).slice(2)),
          url: f.url || f,
          tipo: "foto",
          categoria: f.categoria || "",
          ordem: f.ordem || 0,
          nome: f.nome || ""
        };
      });
    }
    if (!galeria.midias) galeria.midias = [];

    carregarFavs();
    renderHero();
    renderCategorias();
    filtrar();
    bindEventos();

    requestAnimationFrame(function () {
      var h = $(".hero");
      if (h) h.classList.add("loaded");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
