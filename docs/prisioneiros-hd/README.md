# Prisioneiros HD · Impel Down e instâncias normais

Pacote de arte **em revisão**, sem integração ao jogo. Todos os arquivos desta proposta ficam em `docs/prisioneiros-hd/`: não são carregados pelo runtime e não alteram encontros, mapa, colisões, atributos, loot ou saves.

| Lote | Conteúdo | Prévia offline |
| --- | --- | --- |
| Impel Down | 10 prisioneiros, andares 10 a 100 | [Bancada.html](impel-down/Bancada.html) |
| Instâncias normais | 10 inimigos para as instâncias 1 a 9, incluindo uma variante na 9 | [Bancada.html](instancias/Bancada.html) |

Baixe ou clone a branch e abra a bancada desejada no navegador. As bancadas e os manifestos usam caminhos relativos. Não exigem servidor ou login.

- **Arte:** 60 atlas WebP sem perdas e sem fundo; 3 por inimigo. Oeste espelha Leste; Sul e Norte têm poses próprias. Repouso, caminhada, ataque e reação ao dano. São artes originais, com o estilo do Marinheiro de Loguetown como referência.
- **Escala de repouso a 1×:** normal 105 px (régua V6); grandes 120–137 px; Colosso do Abismo 158 px. A altura não é hitbox. Texturas, quadros, pivôs e tempos permaneceram iguais aos lotes apresentados.
- **Editar:** cada pasta tem `animacoes.json` (nomes, alturas, retângulos, pivôs e tempos) e `Bancada.html` (prévia). Se editar o manifesto, mantenha o bloco `const data=…` da respectiva bancada sincronizado. Os nomes das pastas são chaves de arquivo, não IDs do catálogo do jogo.

[Comparação no mapa de Impel Down](comparacao-impel-down.png): personagem V6, Rasga-Espinhos e Colosso. É uma composição offline feita com o renderer do cenário. Não mostra uma sessão do jogo.

## Verificação local

```sh
node docs/prisioneiros-hd/validar-bancada.cjs docs/prisioneiros-hd/impel-down 10
node docs/prisioneiros-hd/validar-bancada.cjs docs/prisioneiros-hd/instancias 10
```

Os testes verificam presença dos atlas, quatro vistas, quatro ações, espelhamento e execução dos controles em ambiente simulado. Não substituem teste de integração ou validação no beta.
