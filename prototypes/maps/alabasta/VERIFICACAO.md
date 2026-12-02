# Verificação — Deserto de Alabasta

## Executado

- `npm test` nesta pasta: **15 aprovados, zero falhas**. Navegação até chegada, retorno, dez encontros e doze marcos; colisões; câmera desktop/estreita; chão por materiais; água mascarada; vento com raízes fixas; tecido sem deformar postes; pausa/retomada; braseiro apagável.
- Suíte dos três arquivos `tests/alabasta-living-*.test.cjs` mais `tests/loguetown-living-integration.test.cjs`: **23 aprovados, zero falhas ou testes ignorados**. Inclui os módulos e PNGs reais, dois entrypoints, ordem de profundidade, estado de carregamento, descarte por câmera e cópia dos arquivos pelo builder.
- Sintaxe JS/Python e verificação de espaços do patch da integração aprovadas.
- Renderização real em Canvas: visão geral 1536 × 1152, três câmeras 1366 × 768 e viewport estreito 390 × 844. Imagens inspecionadas após correções de escala, trilhas e margens.
- Vídeo H.264 em 1280 × 720, 24 fps, oito segundos e 192 frames, gerado pelo mesmo renderer. Enquadramentos da caravana e do oásis; sem áudio.
- HTML autossuficiente: dez imagens e sete scripts incorporados, sem dependências externas de execução.
- Quatro PNGs originais com dimensões e hashes conferidos. Folhas de objetos com transparência real.

## Limites observados

O build global não foi concluído: no checkout seletivo usado nesta tarefa, o comando parou em `ModuleNotFoundError: No module named 'build_portal'`. As rotinas de cópia tocadas pelo patch foram executadas pelos testes com arquivos reais e comparação de bytes; isso não equivale a um build completo do jogo.

Não foi executado playtest completo em navegador. A inspeção visual usa o renderer Canvas real, mas não comprova interação DOM, desempenho no dispositivo do jogador ou a sessão completa de combate online.

O npm emitiu somente o aviso de configuração de ambiente `http-proxy`; os testes terminaram com código zero. O PR permanece sem merge e sem publicação.
