/* Admin — Auth + Firestore + Storage (upload real de fotos e vídeos) */
(function () {
  "use strict";

  var $ = function (s, ctx) { return (ctx || document).querySelector(s); };
  var $$ = function (s, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(s)); };

  var galerias = [];
  var clientes = [];
  var pagina = "dashboard";
  var user = null;
  var uploadQueue = [];

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  }

  function slugify(text) {
    return (text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  }

  function esc(s) {
    var d = document.createElement("div");
    d.textContent = s || "";
    return d.innerHTML;
  }

  function formatarData(str) {
    if (!str) return "—";
    try {
      return new Date(str + "T12:00:00").toLocaleDateString("pt-BR", {
        day: "2-digit", month: "long", year: "numeric"
      });
    } catch (e) { return str; }
  }

  function msgErro(err) {
    var code = (err && err.code) || "";
    var msg = (err && err.message) || String(err);
    console.error("[Admin]", code, msg, err);
    if (code === "permission-denied") return "Permissão negada. Verifique login e regras do Firestore/Storage.";
    if (code === "storage/unauthorized") return "Sem permissão no Storage. Ajuste as regras.";
    if (code === "storage/canceled") return "Upload cancelado.";
    return "Erro: " + msg + (code ? "\nCódigo: " + code : "");
  }

  // ---------- Data ----------
  async function carregarTudo() {
    if (!db) throw new Error("Firestore não disponível");
    var snaps = await Promise.all([
      db.collection(COL_GALERIAS).get(),
      db.collection(COL_CLIENTES).get()
    ]);
    galerias = snaps[0].docs.map(function (d) {
      var data = d.data();
      // Normalizar midias
      if (!data.midias && data.fotos) {
        data.midias = (data.fotos || []).map(function (f, i) {
          return {
            id: f.id || uid("foto"),
            url: typeof f === "string" ? f : (f.url || ""),
            tipo: "foto",
            categoria: f.categoria || "",
            ordem: f.ordem != null ? f.ordem : i,
            nome: f.nome || ""
          };
        });
      }
      if (!data.midias) data.midias = [];
      return Object.assign({ id: d.id }, data);
    });
    clientes = snaps[1].docs.map(function (d) {
      return Object.assign({ id: d.id }, d.data());
    });
    galerias.sort(function (a, b) {
      return (b.criado_em || "").localeCompare(a.criado_em || "");
    });
    clientes.sort(function (a, b) {
      return (a.nome || "").localeCompare(b.nome || "");
    });
  }

  function salvarGaleria(data, id) {
    if (id) return db.collection(COL_GALERIAS).doc(id).update(data);
    return db.collection(COL_GALERIAS).add(data);
  }

  function excluirGaleria(id) {
    return db.collection(COL_GALERIAS).doc(id).delete();
  }

  function salvarCliente(data, id) {
    if (id) return db.collection(COL_CLIENTES).doc(id).update(data);
    return db.collection(COL_CLIENTES).add(data);
  }

  function excluirCliente(id) {
    return db.collection(COL_CLIENTES).doc(id).delete();
  }

  // ---------- Upload Storage ----------
  function uploadArquivo(file, galeriaId, onProgress) {
    return new Promise(function (resolve, reject) {
      if (!storage) return reject(new Error("Storage não disponível"));
      var ext = (file.name.split(".").pop() || "bin").toLowerCase();
      var isVideo = file.type.indexOf("video/") === 0 || ["mp4", "mov", "webm", "m4v"].indexOf(ext) !== -1;
      var tipo = isVideo ? "video" : "foto";
      var nome = uid(tipo) + "." + ext;
      var path = "galerias/" + galeriaId + "/" + nome;
      var ref = storage.ref().child(path);
      var task = ref.put(file, { contentType: file.type || (isVideo ? "video/mp4" : "image/jpeg") });

      task.on(
        "state_changed",
        function (snap) {
          if (onProgress) {
            var pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
            onProgress(pct);
          }
        },
        function (err) { reject(err); },
        function () {
          task.snapshot.ref.getDownloadURL().then(function (url) {
            resolve({
              id: uid(tipo),
              url: url,
              tipo: tipo,
              nome: file.name,
              path: path,
              ordem: Date.now(),
              tamanho: file.size
            });
          }).catch(reject);
        }
      );
    });
  }

  async function uploadMultiplos(files, galeriaId, onProgressTotal) {
    var resultados = [];
    var total = files.length;
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      var midia = await uploadArquivo(file, galeriaId, function (pct) {
        if (onProgressTotal) {
          var geral = Math.round(((i + pct / 100) / total) * 100);
          onProgressTotal(geral, i + 1, total, file.name);
        }
      });
      resultados.push(midia);
    }
    return resultados;
  }

  // ---------- Templates ----------
  function tplDashboard() {
    var totalMidias = galerias.reduce(function (a, g) {
      return a + (g.midias ? g.midias.length : 0);
    }, 0);
    var totalFotos = galerias.reduce(function (a, g) {
      return a + (g.midias ? g.midias.filter(function (m) { return m.tipo === "foto"; }).length : 0);
    }, 0);
    var totalVideos = totalMidias - totalFotos;

    return (
      '<div class="admin-header"><div><h1>Dashboard</h1><p>Visão geral da sua galeria</p></div>' +
      '<button class="btn-primario" data-go="nova-galeria">+ Nova galeria</button></div>' +
      '<div class="stats-grid">' +
        '<div class="stat-card"><div class="num">' + galerias.length + '</div><div class="label">Galerias</div></div>' +
        '<div class="stat-card"><div class="num">' + clientes.length + '</div><div class="label">Clientes</div></div>' +
        '<div class="stat-card"><div class="num">' + totalFotos + '</div><div class="label">Fotos</div></div>' +
        '<div class="stat-card"><div class="num">' + totalVideos + '</div><div class="label">Vídeos</div></div>' +
      '</div>' +
      '<h2 style="font-size:15px;font-weight:700;margin-bottom:12px;color:var(--text-secondary)">Galerias recentes</h2>' +
      '<div class="lista-card">' +
        (galerias.length === 0
          ? '<p style="padding:28px;text-align:center;color:var(--text-muted)">Nenhuma galeria ainda.</p>'
          : galerias.slice(0, 6).map(function (g) {
              var qtd = g.midias ? g.midias.length : 0;
              return (
                '<a href="#" class="lista-item" data-go="editar-galeria:' + esc(g.id) + '">' +
                  '<div class="info"><h3>' + esc(g.nome) + '</h3>' +
                  '<p>' + esc(g.cliente || "—") + " · " + qtd + " mídia" + (qtd !== 1 ? "s" : "") + '</p></div>' +
                  '<span style="font-size:12px;color:var(--azul)">Abrir →</span></a>'
              );
            }).join("")) +
      '</div>'
    );
  }

  function tplGalerias() {
    return (
      '<div class="admin-header"><div><h1>Galerias</h1><p>' + galerias.length + ' galeria(s)</p></div>' +
      '<button class="btn-primario" data-go="nova-galeria">+ Nova galeria</button></div>' +
      '<div class="lista-card">' +
        (galerias.length === 0
          ? '<p style="padding:28px;text-align:center;color:var(--text-muted)">Nenhuma galeria.</p>'
          : galerias.map(function (g) {
              var qtd = g.midias ? g.midias.length : 0;
              var fotos = g.midias ? g.midias.filter(function (m) { return m.tipo === "foto"; }).length : 0;
              var videos = qtd - fotos;
              return (
                '<div class="lista-item">' +
                  '<div class="info"><h3>' + esc(g.nome) + '</h3>' +
                  '<p>' + esc(g.cliente || "—") + " · " + fotos + " foto" + (fotos !== 1 ? "s" : "") + " · " + videos + " vídeo" + (videos !== 1 ? "s" : "") +
                  ' · <span style="color:var(--text-muted)">/' + esc(g.slug) + '</span></p></div>' +
                  '<div class="acoes">' +
                    '<button class="btn-secundario" data-go="editar-galeria:' + esc(g.id) + '">Editar</button>' +
                    '<button class="btn-secundario" data-copiar-link="' + esc(g.slug) + '">Link</button>' +
                  '</div></div>'
              );
            }).join("")) +
      '</div>'
    );
  }

  function tplClientes() {
    return (
      '<div class="admin-header"><div><h1>Clientes</h1><p>' + clientes.length + ' cliente(s)</p></div>' +
      '<button class="btn-primario" data-go="novo-cliente">+ Novo cliente</button></div>' +
      '<div class="lista-card">' +
        (clientes.length === 0
          ? '<p style="padding:28px;text-align:center;color:var(--text-muted)">Nenhum cliente.</p>'
          : clientes.map(function (c) {
              return (
                '<div class="lista-item">' +
                  '<div class="info"><h3>' + esc(c.nome) + '</h3>' +
                  '<p>' + esc(c.email || c.telefone || "—") + '</p></div>' +
                  '<div class="acoes">' +
                    '<button class="btn-secundario" data-go="editar-cliente:' + esc(c.id) + '">Editar</button>' +
                    '<button class="btn-danger" data-excluir-cliente="' + esc(c.id) + '">Excluir</button>' +
                  '</div></div>'
              );
            }).join("")) +
      '</div>'
    );
  }

  function tplFormCliente(c) {
    c = c || {};
    return (
      '<button class="btn-secundario" data-go="clientes" style="margin-bottom:20px">← Voltar</button>' +
      '<div class="admin-header"><div><h1>' + (c.id ? "Editar cliente" : "Novo cliente") + '</h1></div></div>' +
      '<form id="form-cliente" data-id="' + esc(c.id || "") + '" style="max-width:480px">' +
        '<div class="form-grupo"><label class="form-label">Nome *</label>' +
        '<input type="text" name="nome" required value="' + esc(c.nome || "") + '" /></div>' +
        '<div class="form-grupo"><label class="form-label">E-mail</label>' +
        '<input type="email" name="email" value="' + esc(c.email || "") + '" /></div>' +
        '<div class="form-grupo"><label class="form-label">Telefone / WhatsApp</label>' +
        '<input type="text" name="telefone" value="' + esc(c.telefone || "") + '" /></div>' +
        '<div class="form-grupo"><label class="form-label">Observações</label>' +
        '<textarea name="obs" rows="3">' + esc(c.obs || "") + '</textarea></div>' +
        '<button type="submit" class="btn-primario" style="margin-top:8px">Salvar cliente</button>' +
      '</form>'
    );
  }

  function tplFormGaleria(g) {
    g = g || {};
    var isEdit = !!g.id;
    var midias = g.midias || [];

    var optsClientes = clientes.map(function (c) {
      var sel = g.cliente === c.nome ? " selected" : "";
      return '<option value="' + esc(c.nome) + '"' + sel + '>' + esc(c.nome) + '</option>';
    }).join("");

    var catsText = "";
    if (g.categorias && g.categorias.length) {
      catsText = g.categorias.map(function (c) { return c.nome; }).join("\n");
    }

    return (
      '<button class="btn-secundario" data-go="galerias" style="margin-bottom:20px">← Voltar</button>' +
      '<div class="admin-header"><div><h1>' + (isEdit ? "Editar galeria" : "Nova galeria") + '</h1>' +
      (isEdit ? '<p>Slug: /g/?slug=' + esc(g.slug) + '</p>' : "") +
      '</div>' +
      (isEdit ? '<button class="btn-secundario" data-copiar-link="' + esc(g.slug) + '">Copiar link do cliente</button>' : "") +
      '</div>' +

      '<form id="form-galeria" data-id="' + esc(g.id || "") + '">' +
        '<div class="form-row">' +
          '<div class="form-grupo"><label class="form-label">Nome da galeria *</label>' +
          '<input type="text" name="nome" required value="' + esc(g.nome || "") + '" placeholder="Ex: Ensaio Maria & João" /></div>' +
          '<div class="form-grupo"><label class="form-label">Cliente *</label>' +
          '<select name="cliente" required><option value="">Selecione...</option>' + optsClientes + '</select></div>' +
        '</div>' +
        '<div class="form-row">' +
          '<div class="form-grupo"><label class="form-label">Data do evento</label>' +
          '<input type="date" name="data_evento" value="' + esc(g.data_evento || "") + '" /></div>' +
          '<div class="form-grupo"><label class="form-label">Slug (URL)</label>' +
          '<input type="text" name="slug" value="' + esc(g.slug || "") + '" placeholder="gerado automaticamente se vazio" /></div>' +
        '</div>' +
        '<div class="form-grupo"><label class="form-label">Mensagem para o cliente</label>' +
        '<textarea name="mensagem" rows="2" placeholder="Opcional">' + esc(g.mensagem || "") + '</textarea></div>' +
        '<div class="form-grupo"><label class="form-label">URL da capa (opcional)</label>' +
        '<input type="url" name="capa" value="' + esc(g.capa || "") + '" placeholder="https://... ou deixe em branco" /></div>' +
        '<div class="form-grupo"><label class="form-label">Categorias (uma por linha)</label>' +
        '<textarea name="categorias" rows="3" placeholder="Retratos&#10;Making of&#10;Detalhes">' + esc(catsText) + '</textarea></div>' +
        '<div class="form-grupo" style="display:flex;align-items:center;gap:10px">' +
          '<input type="checkbox" name="tem_categorias" id="tem_categorias" ' + (g.tem_categorias ? "checked" : "") + ' style="width:auto" />' +
          '<label for="tem_categorias" class="form-label" style="margin:0">Usar categorias nesta galeria</label></div>' +

        (isEdit ? (
          '<hr style="border:none;border-top:1px solid var(--border);margin:28px 0 20px" />' +
          '<h2 style="font-size:16px;font-weight:700;margin-bottom:12px">Mídias (' + midias.length + ')</h2>' +
          '<div class="upload-zone" id="upload-zone">' +
            '<div class="icon">↑</div>' +
            '<p>Arraste fotos e vídeos aqui ou clique para selecionar</p>' +
            '<span>JPG, PNG, WEBP, MP4, MOV · vários arquivos de uma vez</span>' +
            '<input type="file" id="input-files" multiple accept="image/*,video/*" style="display:none" />' +
          '</div>' +
          '<div class="upload-progress" id="upload-progress">' +
            '<div class="progress-bar"><div class="progress-bar-fill" id="progress-fill"></div></div>' +
            '<p id="progress-text" style="font-size:12px;color:var(--text-muted)"></p>' +
          '</div>' +
          '<div class="admin-media-grid" id="media-grid">' +
            midias.map(function (m) {
              return (
                '<div class="admin-media-item" data-id="' + esc(m.id) + '">' +
                  (m.tipo === "video"
                    ? '<video src="' + esc(m.url) + '" muted></video><div class="tipo-badge">Vídeo</div>'
                    : '<img src="' + esc(m.url) + '" alt="" />') +
                  '<button type="button" class="remove" data-remover="' + esc(m.id) + '" title="Remover">×</button>' +
                '</div>'
              );
            }).join("") +
          '</div>'
        ) : '<p style="font-size:13px;color:var(--text-muted);margin-top:12px">Salve a galeria primeiro para poder enviar fotos e vídeos.</p>') +

        '<div style="margin-top:28px;display:flex;gap:12px;flex-wrap:wrap">' +
          '<button type="submit" class="btn-primario">Salvar galeria</button>' +
          (isEdit ? '<button type="button" class="btn-danger" id="btn-excluir">Excluir galeria</button>' : "") +
        '</div>' +
      '</form>'
    );
  }

  // ---------- Render & Navigation ----------
  function render() {
    var el = $("#conteudo");
    if (!el) return;

    if (pagina === "dashboard") el.innerHTML = tplDashboard();
    else if (pagina === "galerias") el.innerHTML = tplGalerias();
    else if (pagina === "clientes") el.innerHTML = tplClientes();
    else if (pagina === "novo-cliente") el.innerHTML = tplFormCliente(null);
    else if (pagina.indexOf("editar-cliente:") === 0) {
      var cid = pagina.split(":")[1];
      var c = clientes.find(function (x) { return x.id === cid; });
      el.innerHTML = tplFormCliente(c);
    }
    else if (pagina === "nova-galeria") el.innerHTML = tplFormGaleria(null);
    else if (pagina.indexOf("editar-galeria:") === 0) {
      var gid = pagina.split(":")[1];
      var g = galerias.find(function (x) { return x.id === gid; });
      el.innerHTML = tplFormGaleria(g || {});
    }

    // Active nav
    $$(".admin-nav a[data-page]").forEach(function (a) {
      a.classList.toggle("ativo", a.getAttribute("data-page") === pagina.split(":")[0] ||
        (pagina.indexOf("galeria") !== -1 && a.getAttribute("data-page") === "galerias") ||
        (pagina.indexOf("cliente") !== -1 && a.getAttribute("data-page") === "clientes"));
    });

    bindUI();
  }

  function bindUI() {
    // Navegação
    $$("[data-go]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        pagina = btn.getAttribute("data-go");
        render();
      });
    });

    // Copiar link
    $$("[data-copiar-link]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var slug = btn.getAttribute("data-copiar-link");
        var url = window.location.origin + "/g/?slug=" + slug;
        // Se estiver em Vercel ou domínio real, o path pode ser diferente
        if (window.location.pathname.indexOf("/admin") !== -1) {
          url = window.location.origin + window.location.pathname.replace(/\/admin.*/, "") + "/g/?slug=" + slug;
        }
        navigator.clipboard.writeText(url).then(function () {
          alert("Link copiado:\n" + url);
        }).catch(function () {
          prompt("Copie o link:", url);
        });
      });
    });

    // Form cliente
    var formC = $("#form-cliente");
    if (formC) {
      formC.addEventListener("submit", function (e) {
        e.preventDefault();
        var id = formC.getAttribute("data-id") || null;
        var data = {
          nome: formC.nome.value.trim(),
          email: formC.email.value.trim(),
          telefone: formC.telefone.value.trim(),
          obs: formC.obs.value.trim()
        };
        salvarCliente(data, id || undefined)
          .then(function () { return carregarTudo(); })
          .then(function () { pagina = "clientes"; render(); })
          .catch(function (err) { alert(msgErro(err)); });
      });
    }

    // Excluir cliente
    $$("[data-excluir-cliente]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!confirm("Excluir este cliente?")) return;
        var id = btn.getAttribute("data-excluir-cliente");
        excluirCliente(id)
          .then(function () { return carregarTudo(); })
          .then(render)
          .catch(function (err) { alert(msgErro(err)); });
      });
    });

    // Form galeria
    var formG = $("#form-galeria");
    if (formG) {
      formG.addEventListener("submit", function (e) {
        e.preventDefault();
        var id = formG.getAttribute("data-id") || null;
        var nome = formG.nome.value.trim();
        var slug = formG.slug.value.trim() || slugify(nome);
        var catsRaw = (formG.categorias.value || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
        var categorias = catsRaw.map(function (nomeCat, i) {
          return { id: slugify(nomeCat) || ("cat_" + i), nome: nomeCat, ordem: i };
        });

        var data = {
          nome: nome,
          cliente: formG.cliente.value,
          data_evento: formG.data_evento.value || null,
          slug: slug,
          mensagem: formG.mensagem.value.trim(),
          capa: formG.capa.value.trim() || null,
          tem_categorias: formG.tem_categorias.checked,
          categorias: categorias,
          atualizado_em: new Date().toISOString()
        };

        if (!id) {
          data.criado_em = new Date().toISOString();
          data.midias = [];
        }

        var promise = id
          ? salvarGaleria(data, id)
          : salvarGaleria(data).then(function (ref) {
              // após criar, ir para edição
              return carregarTudo().then(function () {
                pagina = "editar-galeria:" + ref.id;
              });
            });

        promise
          .then(function () {
            if (id) return carregarTudo().then(function () {
              pagina = "editar-galeria:" + id;
            });
          })
          .then(render)
          .catch(function (err) { alert(msgErro(err)); });
      });
    }

    // Excluir galeria
    var btnExcluir = $("#btn-excluir");
    if (btnExcluir) {
      btnExcluir.addEventListener("click", function () {
        if (!confirm("Excluir esta galeria e todas as referências? (os arquivos no Storage não são apagados automaticamente)")) return;
        var id = formG.getAttribute("data-id");
        excluirGaleria(id)
          .then(function () { return carregarTudo(); })
          .then(function () { pagina = "galerias"; render(); })
          .catch(function (err) { alert(msgErro(err)); });
      });
    }

    // Upload zone
    var zone = $("#upload-zone");
    var inputFiles = $("#input-files");
    if (zone && inputFiles) {
      zone.addEventListener("click", function () { inputFiles.click(); });
      zone.addEventListener("dragover", function (e) {
        e.preventDefault();
        zone.classList.add("dragging");
      });
      zone.addEventListener("dragleave", function () { zone.classList.remove("dragging"); });
      zone.addEventListener("drop", function (e) {
        e.preventDefault();
        zone.classList.remove("dragging");
        if (e.dataTransfer.files.length) processarUpload(e.dataTransfer.files);
      });
      inputFiles.addEventListener("change", function () {
        if (inputFiles.files.length) processarUpload(inputFiles.files);
        inputFiles.value = "";
      });
    }

    // Remover mídia
    $$("[data-remover]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!confirm("Remover esta mídia da galeria?")) return;
        var midiaId = btn.getAttribute("data-remover");
        var galId = formG.getAttribute("data-id");
        var g = galerias.find(function (x) { return x.id === galId; });
        if (!g) return;
        var novas = (g.midias || []).filter(function (m) { return m.id !== midiaId; });
        salvarGaleria({ midias: novas }, galId)
          .then(function () { return carregarTudo(); })
          .then(function () { pagina = "editar-galeria:" + galId; render(); })
          .catch(function (err) { alert(msgErro(err)); });
      });
    });
  }

  async function processarUpload(fileList) {
    var formG = $("#form-galeria");
    if (!formG) return;
    var galId = formG.getAttribute("data-id");
    if (!galId) {
      alert("Salve a galeria antes de enviar arquivos.");
      return;
    }

    var files = Array.prototype.slice.call(fileList);
    if (!files.length) return;

    var progress = $("#upload-progress");
    var fill = $("#progress-fill");
    var text = $("#progress-text");
    if (progress) progress.classList.add("ativo");

    try {
      var novos = await uploadMultiplos(files, galId, function (pct, atual, total, nome) {
        if (fill) fill.style.width = pct + "%";
        if (text) text.textContent = "Enviando " + atual + "/" + total + " — " + nome + " (" + pct + "%)";
      });

      var g = galerias.find(function (x) { return x.id === galId; });
      var midias = (g && g.midias ? g.midias.slice() : []).concat(novos);

      await salvarGaleria({ midias: midias }, galId);
      await carregarTudo();
      pagina = "editar-galeria:" + galId;
      render();
      alert(novos.length + " arquivo(s) enviados com sucesso!");
    } catch (err) {
      alert(msgErro(err));
    } finally {
      if (progress) progress.classList.remove("ativo");
      if (fill) fill.style.width = "0%";
    }
  }

  // ---------- Auth ----------
  function mostrarPainel() {
    $("#tela-login").classList.add("escondido");
    $("#painel").classList.remove("escondido");
    carregarTudo().then(render).catch(function (err) {
      alert(msgErro(err));
    });
  }

  function mostrarLogin() {
    $("#painel").classList.add("escondido");
    $("#tela-login").classList.remove("escondido");
  }

  function boot() {
    var formLogin = $("#form-login");
    if (formLogin) {
      formLogin.addEventListener("submit", function (e) {
        e.preventDefault();
        var email = $("#email").value.trim();
        var senha = $("#senha").value;
        var erro = $("#erro");
        var btn = formLogin.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = "Entrando..."; }
        if (!auth) {
          if (erro) { erro.style.display = "block"; erro.textContent = "Firebase não inicializou."; }
          if (btn) { btn.disabled = false; btn.textContent = "Entrar"; }
          return;
        }
        auth.signInWithEmailAndPassword(email, senha).catch(function (err) {
          if (erro) {
            erro.style.display = "block";
            erro.textContent =
              err.code === "auth/invalid-credential" ||
              err.code === "auth/wrong-password" ||
              err.code === "auth/user-not-found"
                ? "E-mail ou senha incorretos."
                : err.message;
          }
          if (btn) { btn.disabled = false; btn.textContent = "Entrar"; }
        });
      });
    }

    $("#btn-sair") && $("#btn-sair").addEventListener("click", function (e) {
      e.preventDefault();
      if (auth) auth.signOut();
    });

    // Nav
    $$(".admin-nav a[data-page]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        pagina = a.getAttribute("data-page");
        render();
      });
    });

    if (!auth || !db) {
      var erro = $("#erro");
      if (erro) {
        erro.style.display = "block";
        erro.textContent = "Firebase não carregou. Verifique o firebase-config.js e a conexão.";
      }
      return;
    }

    auth.onAuthStateChanged(function (u) {
      user = u;
      if (u) mostrarPainel();
      else mostrarLogin();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
