# Sistema ISO - Chamada Escolar

Aplicativo em HTML, CSS e JavaScript puro para cadastro de turmas, chamada diária e geração de relatórios em `.txt`.

## Arquivos

- `index.html`: telas do sistema.
- `styles.css`: visual responsivo para computador e celular.
- `app.js`: regras de cadastro, chamada, download e relatório.
- `apps-script.gs`: backend para Google Apps Script + Google Sheets.

## Usar localmente

Abra `index.html` no navegador. Enquanto `CONFIG.API_URL` estiver vazio no `app.js`, o sistema salva os dados no `localStorage` do navegador.

## Configurar Google Sheets

1. Crie uma planilha no Google Drive.
2. Abra `Extensões > Apps Script`.
3. Cole o conteúdo de `apps-script.gs`.
4. Execute a função `setupSheets` uma vez para criar as abas `Turmas` e `Chamadas`.
5. Publique em `Implantar > Nova implantação > App da Web`.
6. Escolha:
   - Executar como: você.
   - Quem pode acessar: qualquer pessoa com o link.
7. Copie a URL do Web App.
8. No `app.js`, cole a URL em `CONFIG.API_URL`.

## Fluxo

1. Cadastre uma turma e adicione os alunos.
2. Abra `Nova chamada`, escolha data e turma.
3. Marque todos como `Presente` ou `Faltou`.
4. Salve a chamada.
5. Baixe o `.txt` da chamada ou gere o `Relatório geral`.

## Regras implementadas

- Não salva chamada com aluno sem marcação.
- Se salvar chamada da mesma data e mesma turma, o registro é atualizado.
- Relatório geral mensal inclui resumo geral, dados por turma, alunos com faltas excessivas e recomendações.
