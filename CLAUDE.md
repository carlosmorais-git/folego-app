# Fôlego

App pessoal de gestão financeira, em português do Brasil. Responde a uma pergunta: **até que mês preciso segurar os gastos?** O usuário informa renda, contas, assinaturas e dívidas, e o app calcula os próximos 12 meses.

- No ar: https://carlosmorais-git.github.io/folego-app/
- Publicação: push na `main`, via GitHub Pages (raiz do repositório)

## Regras do projeto

- **Simples primeiro.** O app cresce aos poucos, conforme o uso real. Não acrescente recurso, tela ou dependência sem pedido.
- **Sem backend por enquanto.** É uma decisão: testar sem custo, VPS ou domínio. Os dados passam entre aparelhos por exportar e importar JSON.
- **Repositório público.** Nunca coloque aqui dados financeiros reais, backups exportados ou segredos. Os valores em `seed()` são inventados e devem continuar assim.
- **Sem build.** Os arquivos do repositório são os que rodam no navegador. Não introduza bundler, TypeScript ou framework sem combinar antes.
- Textos da interface em português, curtos e diretos.

## Versão

`VERSION` no topo do `app.js`. Aparece no rodapé e vai no backup exportado. Suba a cada mudança, com um commit por versão e a versão na mensagem (`fix: ... (v2.0.1)`):

- correção: último número (1.0.0 → 1.0.1)
- recurso novo: número do meio (1.0.1 → 1.1.0)
- mudança que quebra backups antigos: primeiro número (1.1.0 → 2.0.0)

## Rodar

```
python3 -m http.server 8000
```

Abra http://localhost:8000. Abrir o `index.html` com dois cliques não funciona, porque o app usa módulos ES. Não há testes automatizados.

## Arquivos

| Arquivo | Papel |
|---|---|
| `app.js` | Tudo do app: funções auxiliares, classe `App` (estado e cálculos) e `view` (tela) |
| `style.css` | Fonte Archivo, foco, hover (`.row` nas linhas clicáveis, `.q` nos botões de texto), grade da linha do tempo, troca do gráfico (`.desk`) pela lista de meses (`.mob`) abaixo de 1200px, grade do formulário (`.sheet`) e ajustes para telas até 640px |
| `sw.js` | Offline: busca na rede primeiro e usa o cache se falhar |
| `vendor/htm-preact.js` | Preact + htm em um arquivo. Não editar |
| `manifest.webmanifest`, `icons/`, `fonts/` | Instalação e recursos locais |

## Como o `app.js` funciona

- `renderVals()` faz todos os cálculos e devolve um objeto com valores e handlers. `view(v)` só desenha esse objeto. Coloque lógica em `renderVals()`, não na `view`.
- `put(patch, extra)` é o único caminho para alterar dados: grava no `localStorage`, atualiza `updatedAt` e o estado. Use `setState` direto só para estado de tela (mês selecionado, formulário, avisos).
- A maior parte dos estilos fica inline na `view`. O `style.css` tem só o que não dá para fazer inline. Botão com `.row` ou `.q` não leva `background` inline, senão o hover some.

## Visual

- **Sem cards.** Seções separadas por espaço e uma linha. Só formulário e avisos flutuam.
- **Cantos quase retos:** `border-radius: 2px` em campos, botões, avisos, chips e janelas; 1px nos quadradinhos da legenda.
- **Cor só quando informa.** Gastos em tons de tinta, laranja só para dívidas, vermelho só para segurar, âmbar para atenção, verde para folga (meses livres e renda extra). As cores das categorias ficam em `COR`, no topo do `app.js`. O azul `#1F5EDB` é só de ação: botão principal, campo em foco, seleção.
- **Campos:** borda cinza parada, azul de 2px no foco, sem contorno por fora. Vem das classes `.field` (input e select) e `.money` (caixa da renda) no `style.css`; não coloque `border` inline neles.
- **Uma fonte:** Archivo, com eixo de largura. Mais larga no título e na marca (`font-stretch` 112% a 125%), mais estreita nos meses e valores do gráfico (87,5%). Números com `tabular-nums`.
- **Um botão principal**, "Adicionar gasto". Os outros "Adicionar" são links no fim de cada lista.
- **Formulário:** tipos à esquerda, cada um com o quadradinho de cor da legenda e o exemplo de `HINT`; renda extra separada por uma linha. À direita, título do tipo, X para fechar e os campos; rodapé fixo com Excluir à esquerda e Cancelar e Salvar à direita. Até 719px ocupa a tela toda e os tipos viram uma faixa que rola para o lado.
- A abertura é a resposta escrita logo acima da régua dos 12 meses, que marca os trechos de Segurar, Atenção e Livre.

## Dados

Chave no `localStorage`: `folego:v1`.

```js
{
  income: 3200,        // renda base por mês
  limit: 80,           // % da renda base, de 50 a 90
  updatedAt: 0,        // Date.now() da última edição
  exIncome: true,      // a renda ainda é a de exemplo
  items: [
    { id, kind, name, value, on, /* + campos do tipo */ }
  ]
}
```

| `kind` | O que é | Campos extras |
|---|---|---|
| `fixed` | Conta fixa, todo mês | opcional `paid` |
| `sub` | Assinatura, todo mês. `on: false` tira do cálculo | opcional `paid` |
| `debt` | Dívida parcelada. `value` é a parcela | `start`, `end`; opcional `paid` |
| `extra` | Despesa de um mês só | `month`; opcional `less`: ids de contas fixas, assinaturas, dívidas e outras despesas do mesmo mês que ela já inclui (fatura de cartão); opcional `paid` |
| `income` | Renda extra: bico, 13º, férias | `start`, `end` |

- **Mês é um número inteiro:** `ano * 12 + mês`, com janeiro = 0. Dezembro de 2026 = `2026 * 12 + 11`. `start` e `end` são inclusivos.
- `paid: { mês: 'AAAA-MM-DD' }` guarda os meses pagos e o dia em que o pagamento foi marcado (data do aparelho no clique, não se digita). Dívida só guarda meses entre `start` e `end`; despesa do mês, só o mês dela (`payRange()`). Mudar o período ou o mês descarta as marcas que ficaram de fora.
- `ex: true` marca item de exemplo. "Limpar e usar os meus" remove só esses. Editar um item tira a marca.
- Editar pode trocar o tipo do item: `save()` recria o item com os campos do tipo novo e descarta os que não servem.

## Regras de cálculo

- Total do mês = contas fixas + assinaturas ligadas + parcelas ativas + despesas daquele mês.
- Conta paga continua no total do mês: marcar como paga não muda a sobra. Parcela paga sai do "Faltam R$ X em parcelas" e da contagem "× N" da dívida.
- **Contas do mês** ("Contas de <mês>"): contas fixas, assinaturas ligadas, parcelas ativas e despesas do mês. Item que está numa fatura daquele mês não tem pagamento próprio: mostra "Entra em <fatura>" e conta como pago quando a fatura é paga (`paidIn()`). "Falta pagar" soma as faturas pelo valor cheio. "Marcar todas como pagas" marca só o que falta, com a data do dia.
- Despesa com `less` conta só o valor menos os itens marcados (`net()`), nunca abaixo de zero. Assinatura marcada desconta mesmo desligada; dívida só se estiver ativa no mês da despesa; outra despesa só se for do mesmo mês (`billable()`). Id de item excluído é ignorado: a despesa volta a contar o valor cheio. No formulário, uma fatura (despesa com `less`) não aparece na lista de outra, e as opções ficam em abas por tipo (`BILL_TABS`).
- **Sobra** = renda base + rendas extras do mês − total.
- **Comprometido** = total ÷ **renda base**. A renda extra não entra, de propósito: 13º ou bico não deve liberar mais gasto. Por isso um mês pode ser "Segurar" e ainda ter sobra.
- Situação do mês, com `limit` em 80:
  - **Segurar:** acima de 80%
  - **Atenção:** acima de 70% (sempre 10 pontos antes do limite)
  - **Livre:** até 70%
  - **Sem renda:** renda base zerada
- O título principal usa a primeira sequência de meses em "Segurar" e diz quando ela acaba e qual dívida termina.
- A cor do título segue a urgência (`tone` em `renderVals()`): vermelho se "Segurar" começa no mês atual, âmbar escuro se começa depois, cor de tinta normal se nenhum mês passa do limite ou enquanto falta renda ou gasto.
- Dívidas e rendas extras na linha do tempo mostram só as do mês selecionado. "Mostrar todas" (`allSpans`, estado de tela) traz as outras, inclusive as que já terminaram.

## Exportar e importar

- Formato: `{ app: 'folego', version: 1, appVersion, exportedAt, data }`, com `data` igual ao objeto acima. `version` é a versão do formato dos dados; `appVersion` é a do app que exportou.
- Importar **substitui** tudo, não junta. O app confirma antes e avisa se o arquivo for mais antigo.
- `readBackup()` valida e copia **só os campos que conhece**.

## Cuidados ao mexer

- **Campo novo nos dados:** inclua também em `readBackup()`, senão ele some ao importar. Quem já usa tem dados salvos sem o campo, então trate a ausência dele. `save()` recria o item do zero ao editar: inclua o campo ali também.
- **Tipo novo em `KINDS`:** ajuste também `HINT` (exemplos no formulário), `openForm()`, `save()`, `readBackup()` e a soma em `renderVals()`.
- **Arquivo novo:** inclua na lista `FILES` do `sw.js` para funcionar offline.
- **Eventos no Preact:** em campos de texto, número e range use `onInput`. `onChange` só dispara ao sair do campo. Em `select`, checkbox e arquivo, `onChange` está certo.
- **htm:** toda tag vazia precisa fechar (`<input ... />`), e entidades HTML como `&nbsp;` não são convertidas.
- **Janelas (formulário e importar):** enquanto uma está aberta, `componentDidUpdate()` põe a classe `lock` no `html` e o fundo não rola; a janela rola por dentro. Janela nova precisa entrar nessa condição.
- **Foco do formulário:** `wantFocus` leva o cursor ao campo Nome só na abertura. Focar a cada atualização já causou um bug em que o cursor pulava durante a digitação.
- **Valores digitados** passam por `parse()`, que entende `1.234,56`. Para mostrar, use `brl()` ou `brl0()`.
- **`.gitignore` bloqueia todo `*.json`** para proteger os backups. Se um dia precisar de `package.json`, libere só ele com `!package.json`.
- **Acessibilidade:** mantenha `label` nos campos, `aria-label` em botão só com ícone, áreas de toque de pelo menos 44px e o nome da situação escrito, nunca só a cor.

## Antes de publicar

Confira no navegador, em largura de computador e de celular (390px):

1. Adicionar, editar e excluir um item de cada tipo, digitando valores com vários dígitos.
2. Recarregar a página: os dados continuam lá.
3. Exportar, importar o mesmo arquivo e comparar os valores.
4. Console sem erros.

## Ideias em aberto

Nada aqui está decidido. Só faça se for pedido.

- Mostrar o vencimento das contas
- API em Django com login, para sincronizar os aparelhos sem arquivo
