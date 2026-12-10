# Rei dos Mares — investida até o alvo
- Sprite HD transparente, com 352 px de altura visual sem zoom; a referência humana de 105 px dá uma escala de 3,35×. Pivô fixo nas espirais do corpo; sem caminhada.
- Repouso: 8 quadros em ciclo. Ataque: 12 poses interpoladas com um pescoço flexível. O corpo mantém a âncora e a cabeça conserva a escala. O focinho chega ao centro do tile marcado; pode mirar em 46 posições, incluindo diagonais e ambos os lados.
- A mira trava na preparação e não persegue o inimigo depois. Impacto aos 450 ms, no quadro de índice 6; depois o pescoço recolhe. O verificador de linha livre pode excluir destinos bloqueados.
- O alvo visual e a área que recebe dano usam a mesma coordenada de impacto. O renderizador reaproveita o atlas do repouso; não carrega um arquivo diferente para cada alcance.
- Para revisar, sirva a raiz do repositório por HTTP e abra `docs/rei-dos-mares/preview.html`. O HTML independente não precisa de servidor.
- A prévia de arte permanece isolada: por si só, não registra criaturas no catálogo, cria spawns, aplica dano ou concede recompensas. A integração no jogo reutiliza esta mesma sprite e geometria na [Expedição da Tripulação](../CREW-EXPEDITION.md), com chefe imortal, combate individual e recompensas confirmadas pelo servidor.
- Validação: `node --test tests/sea-king-draft.test.cjs`.
