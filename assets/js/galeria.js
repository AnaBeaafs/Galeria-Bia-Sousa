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
    atualizarFavChip();
  }

  function atualizarFavChip() {
    var n = favoritos.length;
    var el = $("#fav-count");
    if (el) el.textContent = String(n);
    var chip = $("#fav-chip");
    if (chip) chip.classList.toggle("ativo", filtroCat === "favoritas");
  }

  // Destaques estilo Instagram: lista custom em galeria.destaques
  // ou fallback automático por categorias / amostra
  function getDestaques() {
    var custom = galeria && galeria.destaques;
    if (custom && custom.length) {
      return custom.map(function (d, i) {
        var ids = d.midiaIds || d.midias || [];
        var capa = d.capa;
        if (!capa && ids.length) {
          var found = todasMidias().find(function (m) { return m.id === ids[0] || (typeof ids[0] === "object" && m.id === ids[0].id); });
          if (found) capa = found.thumb || found.url;
        }
        if (!capa) {
          var fotos = todasMidias().filter(function (m) { return m.tipo !== "video"; });
          if (fotos[i]) capa = fotos[i].thumb || fotos[i].url;
        }
        return {
          id: d.id || ("hl_" + i),
          nome: d.nome || ("Destaque " + (i + 1)),
          capa: capa || "",
          midiaIds: ids.map(function (x) { return typeof x === "string" ? x : (x && x.id); }).filter(Boolean)
        };
      });
    }
    // Fallback: uma bolinha por categoria (se houver)
    if (galeria.tem_categorias && galeria.categorias && galeria.categorias.length) {
      return galeria.categorias.slice(0, 8).map(function (c) {
        var daCat = todasMidias().filter(function (m) {
          return m.categoria === c.id || (m.categorias && m.categorias.indexOf(c.id) !== -1);
        });
        var capa = daCat[0] ? (daCat[0].thumb || daCat[0].url) : "";
        return {
          id: "cat_" + c.id,
          nome: c.nome,
          capa: capa,
          midiaIds: daCat.map(function (m) { return m.id; }),
          isCategoria: true,
          categoriaId: c.id
        };
      }).filter(function (d) { return d.midiaIds.length; });
    }
    return [];
  }

  var destaqueAtivo = null;

  function renderDestaques() {
    var wrap = $("#destaques");
    var track = $("#destaques-track");
    if (!wrap || !track) return;
    var lista = getDestaques();
    if (!lista.length) {
      wrap.classList.add("escondido");
      return;
    }
    wrap.classList.remove("escondido");
    track.innerHTML = lista.map(function (d) {
      var ativo = destaqueAtivo === d.id ? " ativo" : "";
      return (
        '<button type="button" class="destaque-item' + ativo + '" data-hl-id="' + esc(d.id) + '">' +
          '<div class="destaque-ring"><div class="destaque-ring-inner">' +
            (d.capa ? '<img src="' + esc(d.capa) + '" alt="" loading="lazy" />' : "") +
          '</div></div>' +
          '<div class="d-nome">' + esc(d.nome) + '</div>' +
        '</button>'
      );
    }).join("");
  }

  function aplicarDestaque(hlId) {
    var lista = getDestaques();
    var d = lista.find(function (x) { return x.id === hlId; });
    if (!d) return;
    if (destaqueAtivo === hlId) {
      // desmarca
      destaqueAtivo = null;
      filtroCat = "";
      filtrar();
      renderDestaques();
      return;
    }
    destaqueAtivo = hlId;
    if (d.isCategoria && d.categoriaId) {
      filtroCat = d.categoriaId;
      filtrar();
    } else if (d.midiaIds && d.midiaIds.length) {
      // filtra só as mídias do destaque
      var ids = d.midiaIds;
      midiasFiltradas = todasMidias().filter(function (m) {
        return ids.indexOf(m.id) !== -1;
      });
      if (filtroTipo) {
        midiasFiltradas = midiasFiltradas.filter(function (m) { return m.tipo === filtroTipo; });
      }
      renderGrid();
    }
    renderDestaques();
    renderCategorias();
  }

  function mostrarErro(detalhe) {
    var main = $("main") || document.body;
    main.innerHTML =
      '<div class="empty-state" style="min-height:70vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">' +
      '<h3>Galeria não encontrada</h3>' +
      '<p>' + esc(detalhe || "Confira o link ou se a galeria foi salva.") + '</p></div>';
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
        return { __erro: (e && e.code) || (e && e.message) || "firestore" };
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

  function temVideosAtivo() {
    // Só mostra/aceita vídeo se a galeria foi criada com a opção ligada
    // e de fato existir pelo menos um vídeo
    if (!galeria) return false;
    if (galeria.tem_videos === false || galeria.tem_videos === "false") return false;
    if (galeria.tem_videos === true || galeria.tem_videos === "true") {
      return (galeria.midias || []).some(function (m) { return m.tipo === "video"; });
    }
    // legado sem flag: só se já houver vídeo cadastrado
    return (galeria.midias || []).some(function (m) { return m.tipo === "video"; });
  }

  function todasMidias() {
    var lista = (galeria && galeria.midias) ? galeria.midias.slice() : [];
    if (!temVideosAtivo()) {
      lista = lista.filter(function (m) { return m.tipo !== "video"; });
    }
    return lista;
  }

  function temFotosEVideos() {
    var lista = todasMidias();
    var f = lista.some(function (m) { return m.tipo !== "video"; });
    var v = lista.some(function (m) { return m.tipo === "video"; });
    return f && v;
  }

  function renderTabsTipo() {
    var wrap = $("#tabs-tipo");
    if (!wrap) return;
    // Só mostra Fotos/Vídeos se existirem os dois tipos E vídeos estiverem habilitados
    if (!temFotosEVideos()) {
      wrap.innerHTML = "";
      wrap.classList.add("escondido");
      filtroTipo = "";
      return;
    }
    wrap.classList.remove("escondido");
    var opts = [
      { t: "foto", label: "Fotos" },
      { t: "video", label: "Vídeos" }
    ];
    wrap.innerHTML = opts.map(function (o) {
      var ativo = filtroTipo === o.t ? " ativo" : "";
      // se nenhum filtro de tipo, nenhum fica "ativo" — categorias "Todas" cobre o resto
      return '<button type="button" class="tab-tipo' + ativo + '" data-tipo="' + o.t + '">' + o.label + '</button>';
    }).join("");
  }

  function filtrar() {
    var lista = todasMidias();

    // se filtro de categoria/favoritas manual, solta o destaque ativo
    if (filtroCat && destaqueAtivo) {
      var hls = getDestaques();
      var still = hls.find(function (h) {
        return h.id === destaqueAtivo && (h.categoriaId === filtroCat || filtroCat === "favoritas");
      });
      if (!still) destaqueAtivo = null;
    }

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
    if (img) {
      var capa = galeria.capa;
      if (!capa && galeria.midias) {
        var primeira = galeria.midias.filter(function (m) { return m.tipo !== "video" && m.url; })[0];
        if (primeira) capa = primeira.url;
      }
      if (capa) {
        img.src = capa;
        img.alt = galeria.nome || "";
        img.onload = function () { img.classList.add("carregada"); };
        hero.classList.remove("sem-capa");
      } else {
        hero.classList.add("sem-capa");
      }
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

    // Um único "Todas" (não repetir com abas de tipo)
    var html = '<button type="button" class="cat-btn' + (filtroCat === "" && !filtroTipo ? " ativo" : "") + '" data-cat="">Todas</button>';
    html += '<button type="button" class="cat-btn' + (filtroCat === "favoritas" ? " ativo" : "") + '" data-cat="favoritas">♥ Favoritas</button>';

    if (galeria.tem_categorias && galeria.categorias && galeria.categorias.length) {
      var cats = galeria.categorias.slice().sort(function (a, b) {
        return (a.ordem || 0) - (b.ordem || 0);
      });
      cats.forEach(function (c) {
        html += '<button type="button" class="cat-btn' + (filtroCat === c.id ? " ativo" : "") + '" data-cat="' + esc(c.id) + '">' + esc(c.nome) + '</button>';
      });
    }
    wrap.innerHTML = html;
    renderTabsTipo();
  }

  function renderGrid() {
    var grid = $("#grid-media");
    if (!grid) return;

    var cont = $(".contador-num");
    if (cont) {
      var total = midiasFiltradas.length;
      var fotos = midiasFiltradas.filter(function (m) { return m.tipo !== "video"; }).length;
      var videos = midiasFiltradas.filter(function (m) { return m.tipo === "video"; }).length;
      cont.textContent = total + (total === 1 ? " foto" : " fotos") +
        (videos ? " · " + videos + " vídeo" + (videos !== 1 ? "s" : "") : "");
    }

    renderDestaques();
    atualizarFavChip();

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
              '<div class="badge-video">Vídeo</div>'
            : '<img src="' + esc(thumb) + '" alt="" loading="lazy" />') +
          '<div class="item-overlay"></div>' +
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

    var lbFav = $(".lb-fav");
    if (lbFav) {
      lbFav.textContent = isFav(m.id) ? "♥" : "♡";
      lbFav.classList.toggle("ativo", isFav(m.id));
    }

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
    // Tabs de tipo são recriadas dinamicamente — usar delegação
    var tabsWrap = $("#tabs-tipo");
    if (tabsWrap) {
      tabsWrap.addEventListener("click", function (e) {
        var btn = e.target.closest(".tab-tipo");
        if (!btn) return;
        var t = btn.getAttribute("data-tipo") || "";
        // segundo clique no mesmo desmarca (volta para todas)
        filtroTipo = (filtroTipo === t) ? "" : t;
        renderCategorias();
        filtrar();
      });
    }

    // Categorias (delegação)
    document.addEventListener("click", function (e) {
      var catBtn = e.target.closest(".cat-btn");
      if (catBtn) {
        filtroCat = catBtn.getAttribute("data-cat") || "";
        // "Todas" limpa também o filtro foto/vídeo
        if (filtroCat === "") filtroTipo = "";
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
        atualizarFavChip();
        if (filtroCat === "favoritas") filtrar();
        return;
      }

      var hl = e.target.closest("[data-hl-id]");
      if (hl) {
        aplicarDestaque(hl.getAttribute("data-hl-id"));
        return;
      }

      var item = e.target.closest(".grid-item");
      if (item) {
        var idx = parseInt(item.getAttribute("data-idx"), 10);
        if (!isNaN(idx)) abrirLB(idx);
      }
    });

    var favChip = $("#fav-chip");
    if (favChip) {
      favChip.addEventListener("click", function () {
        filtroCat = filtroCat === "favoritas" ? "" : "favoritas";
        renderCategorias();
        filtrar();
        atualizarFavChip();
      });
    }

    var lbFavBtn = $(".lb-fav");
    if (lbFavBtn) {
      lbFavBtn.addEventListener("click", function () {
        var m = midiasFiltradas[indiceLB];
        if (!m) return;
        toggleFav(m.id);
        atualizarLB();
        // sync grid hearts
        $$("[data-fav='" + m.id + "']").forEach(function (btn) {
          btn.classList.toggle("ativo", isFav(m.id));
          btn.textContent = isFav(m.id) ? "♥" : "♡";
        });
        if (filtroCat === "favoritas") filtrar();
      });
    }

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
    if (galeria && galeria.__erro) {
      var codigo = String(galeria.__erro);
      if (codigo.indexOf("permission") !== -1) {
        return mostrarErro("O Firestore bloqueou a leitura. Em Rules, a coleção galerias precisa de allow read: if true.");
      }
      return mostrarErro("Não foi possível ler o banco: " + codigo);
    }
    if (!galeria) return mostrarErro("Nenhuma galeria com o slug \"" + slug + "\".");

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
