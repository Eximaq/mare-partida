# Tripulações do Kaizoku Idle

A entrada fica em **Social → Tripulação**. Sem Tripulação só é exibido depois de uma resposta autenticada confirmando que não há vínculo. A demonstração local não cria tripulações nem mantém dados de grupo no navegador.

## Estado e regras

- As migrações `0042_crews.sql` e `0043_crew_professions.sql` são aditivas. O servidor aplica permissões, unicidade, bloqueios de entrada, cotas e progresso em transações. Comandos usam o controle e os recibos existentes para impedir reentrega. O navegador recebe somente as projeções necessárias.
- Nome, sigla e bandeira de 32 × 32 são definidos na fundação. O personagem conserva o nome original. Bandeira e sigla aparecem na ficha, no porto, nas listas do grupo e nos rankings; registros históricos não são reescritos.
- Saída voluntária bloqueia criação/entrada por 12 horas. Quem dissolve fica bloqueado por 24 horas; os demais membros não herdam essa penalidade. O servidor revalida limite, vaga, nível e permissão na aceitação de cada pedido.
- O casco tem capacidades 12, 16, 20, 25 e 30. A instalação começa no nível 1 e vai até 5. A tesouraria só registra Berry debitado do jogador. As obras usam a tesouraria; não consomem Berry do personagem diretamente.
- Cada missão coletiva guarda a capacidade do casco usada ao começar o ciclo. Entrada, saída e obra no mesmo ciclo não alteram a meta. Abates e vitórias usam recibos de combate; uma vitória em grupo conta uma vez por tripulação representada.
- Uma profissão permanente por personagem. As cinco usam o mesmo conjunto de regras: contribuição, caça compatível, material pessoal com 10% de chance por abate elegível e Impel Down (ou patrulha substituta quando indisponível). O servidor fecha o ciclo na segunda-feira às 00h UTC. Os materiais são contadores vinculados ao objetivo semanal, sem preço, transferência ou item na mochila.
- O bônus de cada profissão usa o especialista de maior nível e é limitado pela instalação; não soma duplicatas. Médico afeta poções, Oficial de Comando afeta XP de combate, Cozinheiro afeta Vitalidade, Carpinteiro afeta o custo de obras, e Navegador afeta Berry de monstros.
- Ranking global: soma do poder registrado dos membros ativos da tripulação, com desempate por XP, data de criação e ID. O ranking de jogadores por facção continua disponível.


## HUD, benefícios e custos

A janela mostra o saldo de contribuição no cabeçalho. A coluna direita abre a listagem, a criação e a profissão. No celular, esses controles ficam em uma linha acima do conteúdo. Personagens que já têm tripulação podem consultar a listagem, com a criação e as ações de recrutamento para outra tripulação bloqueadas.

A profissão exibe o benefício coletivo ativo, o potencial no nível máximo, a XP até o próximo nível e os contratos. O servidor consulta o total da semana para a barra e mantém os recibos de XP no banco.

| Profissão | Máximo anterior | Máximo atual |
| --- | ---: | ---: |
| Médico, vida recuperada por poções | 10% | 15% |
| Oficial de Comando, XP de combate | 10% | 10% |
| Cozinheiro, Vitalidade | 2% | 10% |
| Carpinteiro, desconto em Berry nas obras | 5% | 25% |
| Navegador, Berry obtido de monstros | 5% | 25% |

O nível efetivo é o menor entre o maior nível da profissão no grupo, o dobro do nível da instalação correspondente e 10. Cada nível efetivo vale um décimo do máximo. O bônus usa o maior efeito de cada profissão e se aplica à tripulação inteira.

| Obra | Antes, níveis 2 a 5 | Agora, níveis 2 a 5 |
| --- | --- | --- |
| Instalação | 12.000 / 25.000 / 50.000 / 85.000 | 36.000 / 75.000 / 150.000 / 255.000 |
| Casco | 24.000 / 50.000 / 100.000 / 170.000 | 72.000 / 150.000 / 300.000 / 510.000 |

O preço em Berry usa o desconto ativo antes da obra e arredonda para cima. Por exemplo, uma instalação de 36.000 Berry custa 27.000 com desconto de 25%. A curva de XP e as obras já concluídas são preservadas.

## Balanceamento inicial

| Objetivo | XP hoje | Perfil futuro, com Boss Semanal |
|---|---:|---:|
| Contribuição | 150 | 120 |
| Caça | 250 | 200 |
| Coleta | 400 | 320 |
| Impel Down ou patrulha substituta | 200 | 160 |
| Boss Semanal, na terceira conclusão distinta | — | 200 |
| Total máximo semanal | 1.000 | 1.000 |

Os níveis profissionais 1–10 exigem, em XP acumulada: **0, 400, 1.000, 1.800, 2.800, 4.000, 5.400, 7.000, 8.800 e 10.800**. Considerando apenas os contratos semanais, dez ciclos completos entregam até 10.000 XP; o nível 10 exige pelo menos onze ciclos. A [Tarefa Diária da profissão](PROFESSION-DAILY-MINIGAMES.md) acrescenta até 50 XP por dia fora desse teto semanal e permite antecipar a progressão, preservando o teto total de 10.800 XP. A meta cheia de contribuição é 4.900 Berry (70% da cota semanal de 7.000), reduzida proporcionalmente na entrada tardia. Custos e parâmetros provisórios ficam em `crew-config.ts` e `crew-profession-rules.ts`. Consulte [a calibração das profissões](architecture/CREW-PROFESSION-CALIBRATION.md) para metas, taxas do simulador e projeções de 56 horas.

## Arte

A interface reutiliza o metal escuro, a madeira, molduras e ícones de Kaizoku Idle. Os cascos evolutivos, recortes de instalações e materiais usam PixelLab Pro; o desenho do jogador é renderizado separadamente, com canal alfa. Os níveis intermediários usam o recorte disponível da instalação e o acabamento visual do nível. A arte é estática, carregada pela interface, sem geração em jogo.

| Origem | Uso |
|---|---|
| PixelLab, galeria `4a417e45-5072-56f0-965a-bfb9fb99579f` | Casco inicial; substitui o piloto cortado |
| PixelLab, galeria `9b1b2ace-8dec-5fd5-bf61-16b871263208` | Enfermaria, 2 recortes |
| PixelLab, galeria `b7b36d29-253c-5c6e-891c-6d3498d74ae0` | Cascos 2–5, recortados e espelhados para a perspectiva comum |
| PixelLab, galerias `0cf4be1f-f81e-5751-930c-77d9222a65ad` e `3284823c-9327-5c23-a3a9-e3417256c175` | Cozinha, cabine, oficina, navegação, armazém e alojamentos |
| PixelLab, galeria `d65b4f2e-8643-5a60-aa99-2bad824214aa` | Cinco materiais dos contratos profissionais |
| KaizokuIdle Adventure, cinco artes fornecidas pelo mantenedor para o mesmo regime das demais imagens do jogo | Seleção de profissões. Chopper, Shanks, Sanji, Franky e Nami foram codificados em WebP de 480 × 600 em `assets/ui/crew/portraits/`, com a composição original |

## Pendências permanentes

| ID | Estado e próximo passo |
|---|---|
| CREW-PVP | Guerra dos Mares inativa. O perfil reserva o maior XP coletivo; faltam evento real e condição oficial. |
| PROF-WEEKLY-BOSS | Indisponível em produção. Conectar o evento real de três conclusões distintas e ligar o perfil de XP a partir de um novo ciclo. |
| CREW-SHOP-CATALOG | Loja sem itens ou compras. Definir catálogo, custos, descontos e limites. |
| CREW-BALANCE | Ajustar custos, cotas, curvas e efeitos após observar a economia e o ritmo de grupos reais. |
| CREW-PROFESSIONAL-MISSIONS | Calibrar ritmo de coleta e caça por mapa, contribuição em Berry e dificuldade de Impel Down com telemetria real. |
| CREW-IDENTITY-EDIT | Edição de nome, sigla e bandeira depois da fundação permanece desativada. |
| CREW-EXPULSION-POLICY | Nenhuma penalidade adicional de expulsão nesta versão. |
