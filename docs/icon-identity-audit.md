# Auditoria e renovação dos ícones — Kaizoku Idle

Data: 5 de dezembro de 2026. Base auditada: `64bc20e2e5bddcbc814a2326b64370c7c3436bd6`.

## Entregas

- [Catálogo visual em PDF — 13 páginas](icon-audit-20261205/Kaizoku_Idle_Catalogo_Icones.pdf)
- [Pacote de artes em PNG](icon-audit-20261205/Kaizoku_Idle_Icones.zip)
- [Inventário original com IDs, caminhos e hashes](icon-audit-20261205/catalog-original.json)
- [Mapeamento dos 147 talentos, antes e depois](icon-audit-20261205/talent-mapping.csv)
- [Inventário de arquivos de interface](icon-audit-20261205/ui-assets.csv)
- [Manifesto das novas artes e variantes](../assets/ui/icon-refresh-20261205/manifest.json)
- [Integração, resultados de CI e situação da publicação](https://github.com/Eximaq/mare-partida/pull/452)

Foram criadas **34 artes** a partir das referências visuais existentes no jogo: cinco profissões, sete instalações, três objetivos, Vitalidade, 17 efeitos de talentos comuns e Escudo de Energia. Outras **20 artes existentes** passaram a ser selecionadas ou utilizadas consistentemente: sete classes, 12 habilidades Rank S e o Livro da Vontade. O PDF mostra todas as 54 imagens relacionadas à mudança.

## Cobertura e método

| Grupo | Registros verificados |
|---|---:|
| Talentos | 147: 105 comuns e 42 especiais |
| Itens | 253 definições, 247 caminhos e blobs distintos |
| Frutas | 30 |
| Habilidades de frutas | 65 |
| Haki | 19: 16 nós e 3 fragmentos |
| Habilidades de classes | 14 |
| Artes do compêndio de espadas | 80: coleções e fragmentos |
| Identidades de classes | 7 |

Os grupos se sobrepõem. Itens também incluem frutas, fragmentos e espadas; os números não representam uma soma de arquivos únicos.

O levantamento cruza configurações em execução, arquivos de imagem, hashes Git e os pontos que renderizam a interface. Foram lidos 78 arquivos de interface/CSS/HTML e catalogadas 375 referências literais distintas, além dos caminhos montados dinamicamente pelos catálogos. O CSV de `assets/ui` inclui símbolos, retratos, superfícies, molduras e outras imagens de apoio. A classificação nesse CSV é auxiliar; ausência de consumidor literal não prova que um arquivo esteja sem uso. Não foram removidos diretórios antigos nem imagens de fallback.

## Problemas corrigidos

### Talentos

Os 105 talentos comuns usavam sete símbolos genéricos, embora representem **23 conceitos**. O novo mapeamento é explícito por efeito, substituindo a heurística por expressão regular.

As 17 artes novas mudam a imagem de **62 nós comuns**. Os outros 43 continuam com seis imagens pertinentes: dano físico, vida, defesa, precisão, movimento e dano elemental. As quatro duplas de unidade — vida fixa/percentual, defesa fixa/percentual, energia fixa/percentual e cura fixa/percentual — continuam compartilhando a identidade do mesmo efeito.

Passam a se distinguir velocidade de ataque/movimento/esquiva, chance crítica/precisão/dano crítico, vida/roubo/regeneração/cura, defesa/mitigação/bônus de escudo, dano físico/penetração, e dano elemental/energia/recuperação/eficiência/área/penetração mágica. Saque raro deixa de ser representado por uma fruta genérica.

Dos 42 talentos especiais, 41 foram preservados. Escudo de Energia recebeu uma barreira mecânica coerente com o Ciborgue, substituindo a composição com coração e letra K. Os 14 ícones de habilidades de classe foram conferidos e mantidos: são distintos e pertinentes.

### Vida, Vitalidade e estatísticas

Vida mantém o coração. Vitalidade recebe um torso robusto no caminho canônico `attributes/vitality.png`, alcançando criação, status, inventário e forja. Os consumidores dessa imagem recebem uma revisão de cache.

O renderizador das linhas de itens passa de seis caminhos compartilhados para **13 caminhos distintos nas 13 estatísticas verificadas**. Força, Destreza, Vitalidade, Inteligência, Espírito, chance crítica, Energia, velocidade de ataque e dano crítico passam a usar o símbolo correspondente. Ataque, defesa, vida e poder mantêm imagens adequadas.

O compêndio utiliza coração para “Vida máxima base”. Os cabeçalhos de Sobrevivência e Regeneração recebem derivados de 64 px das imagens corretas, preservando o contrato visual da tela de personagem.

### Profissões, instalações e objetivos

Médico, Oficial de Comando, Cozinheiro, Carpinteiro e Navegador recebem novas artes em seleção, confirmação, perfil, visão geral, membros e contratos. O alias `commander` continua resolvendo para `command`.

As sete instalações recebem imagens próprias, diferentes das profissões relacionadas: o Médico usa bolsa e a Enfermaria usa leito; o Carpinteiro usa ferramentas e a Oficina usa bancada; o Navegador usa bússola e a sala usa globo/sextante.

Chefes, Guerra dos Reinos e caçada deixam de compartilhar símbolos genéricos. Os identificadores `war` e `kingdom-war` continuam compartilhando a imagem do mesmo evento. Objetivos de moeda e Impel Down mantêm a representação do próprio recurso ou modo.

A regra CSS das instalações preserva largura e altura iguais mesmo diante das regras mais específicas do painel mobile. Os retratos profissionais e os cenários completos do navio continuam sendo usados em suas funções originais.

### Artes já existentes

As sete classes passam a resolver a imagem pela mesma arma inicial já utilizada na criação. A resolução em talentos ocorre no momento da renderização, respeitando a ordem dos scripts.

O fallback de Rank S seleciona 12 ícones revisados de Yami, Mera, Gura e Hie que já estavam no repositório. Valores, custos, recargas e a lógica de combate permanecem iguais. Os spritesheets de Doru foram preservados; não são ícones intercambiáveis. O Livro da Vontade usa a imagem HD existente.

## Relação das 34 artes novas

| Arte | Categoria | Arquivo integrado |
|---|---|---|
| Médico | Profissão | `assets/ui/icon-refresh-20261205/profession-doctor.png` |
| Oficial de Comando | Profissão | `assets/ui/icon-refresh-20261205/profession-command.png` |
| Cozinheiro | Profissão | `assets/ui/icon-refresh-20261205/profession-cook.png` |
| Carpinteiro | Profissão | `assets/ui/icon-refresh-20261205/profession-carpenter.png` |
| Navegador | Profissão | `assets/ui/icon-refresh-20261205/profession-navigator.png` |
| Objetivo: chefe | Objetivo | `assets/ui/icon-refresh-20261205/objective-boss.png` |
| Objetivo: Guerra dos Reinos | Objetivo | `assets/ui/icon-refresh-20261205/objective-war.png` |
| Objetivo: caçada | Objetivo | `assets/ui/icon-refresh-20261205/objective-hunt.png` |
| Casco e alojamentos | Instalação | `assets/ui/icon-refresh-20261205/facility-hull.png` |
| Enfermaria | Instalação | `assets/ui/icon-refresh-20261205/facility-infirmary.png` |
| Cozinha | Instalação | `assets/ui/icon-refresh-20261205/facility-galley.png` |
| Cabine de comando | Instalação | `assets/ui/icon-refresh-20261205/facility-command.png` |
| Oficina | Instalação | `assets/ui/icon-refresh-20261205/facility-workshop.png` |
| Sala de navegação | Instalação | `assets/ui/icon-refresh-20261205/facility-navigation.png` |
| Armazém comercial | Instalação | `assets/ui/icon-refresh-20261205/facility-warehouse.png` |
| Vitalidade | Atributo | `assets/ui/character-studio/attributes/vitality.png` |
| Penetração física | Talento | `assets/ui/icon-refresh-20261205/talent-penetration.png` |
| Chance crítica | Talento | `assets/ui/icon-refresh-20261205/talent-crit.png` |
| Mitigação de dano | Talento | `assets/ui/icon-refresh-20261205/talent-mitigation.png` |
| Roubo de vida | Talento | `assets/ui/icon-refresh-20261205/talent-lifesteal.png` |
| Velocidade de ataque | Talento | `assets/ui/icon-refresh-20261205/talent-attackSpeed.png` |
| Regeneração de energia | Talento | `assets/ui/icon-refresh-20261205/talent-energyRegen.png` |
| Regeneração de vida | Talento | `assets/ui/icon-refresh-20261205/talent-healthRegen.png` |
| Dano crítico | Talento | `assets/ui/icon-refresh-20261205/talent-critDamage.png` |
| Esquiva | Talento | `assets/ui/icon-refresh-20261205/talent-evasion.png` |
| Alcance | Talento | `assets/ui/icon-refresh-20261205/talent-range.png` |
| Energia máxima | Talento | `assets/ui/icon-refresh-20261205/talent-energy.png` |
| Chance de saque raro | Talento | `assets/ui/icon-refresh-20261205/talent-rareChance.png` |
| Área de efeito | Talento | `assets/ui/icon-refresh-20261205/talent-aoe.png` |
| Penetração mágica | Talento | `assets/ui/icon-refresh-20261205/talent-magicPen.png` |
| Eficiência de energia | Talento | `assets/ui/icon-refresh-20261205/talent-energyEfficiency.png` |
| Potência de cura | Talento | `assets/ui/icon-refresh-20261205/talent-healing.png` |
| Bônus de escudo | Talento | `assets/ui/icon-refresh-20261205/talent-shieldBonus.png` |
| Escudo de Energia | Talento especial | `assets/ui/talents/special/energyShield.png` |

## Referências e exportação

As referências foram os cinco retratos profissionais do jogo e os medalhões existentes de coração, escudo e espada. Os três atlas gerados estão em `docs/icon-audit-20261205/sources/`. Cada arte tem origem, célula e recorte registrados no manifesto.

Os recortes foram ajustados aos espaços transparentes reais de cada atlas. Os arquivos mantêm RGBA, margens transparentes e proporção; a compressão é sem perdas. As dimensões seguem os contratos existentes:

- 15 ícones de profissões, instalações e objetivos: **96 × 96**.
- 17 talentos comuns e Escudo de Energia: **256 × 256**, compatíveis com o teste de canvas em alta densidade.
- Vitalidade: **64 × 64**, compatível com os símbolos de personagem.
- Duas variantes de cabeçalhos: **64 × 64**; são derivados das mesmas artes, sem contar como conceitos novos.
- Cópias de revisão das 34 novas artes: **192 × 192**.

O pacote ZIP inclui artes para o jogo, cópias de revisão, as 20 imagens existentes relacionadas, as duas variantes, manifesto e tabelas do levantamento.

## Reutilizações preservadas por pertinência

O mesmo efeito em unidades fixas e percentuais continua com a mesma imagem. Seis ranks de fragmento de Akuma compartilham o símbolo do material, e dois ranks de fragmento de arma compartilham outra imagem; texto e raridade identificam o rank. Isso foi registrado no catálogo e não foi tratado como diferença de efeito.

Identificadores, saves, progressão, atributos, custos, recargas e funcionamento dos talentos não são alterados por esta integração.

## Verificação e limites

A conferência de exportação comparou os pixels RGBA antes e depois de codificar/decodificar cada PNG, sem diferenças. As imagens foram inspecionadas visualmente e os recortes não cortam as bordas das artes. O PDF contém 13 páginas, com todas as 34 novas artes e as 20 existentes relacionadas.

Foram adicionados testes de comportamento para colisões semânticas de talentos, renderização das estatísticas do inventário, consumidores de profissões/instalações/objetivos, ordem real dos scripts das classes e seleção dos ícones Rank S/Haki. O workflow focado executa os testes nativos e valida o PDF com um parser independente, além de gerar páginas renderizadas como evidência.

O repositório já contém falhas de CI anteriores a este trabalho. A comparação está documentada em [baseline-checks.json](icon-audit-20261205/baseline-checks.json); o status da base não é atribuído às novas artes. Os resultados efetivos no commit integrado e a situação da publicação são registrados no [PR #452](https://github.com/Eximaq/mare-partida/pull/452). A criação deste catálogo não afirma, por si só, que o jogo publicado já foi atualizado.
