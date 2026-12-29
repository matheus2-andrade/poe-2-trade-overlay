# Visual do instalador e do desinstalador: as cores do docs/DESIGN.md nas telas padrão do NSIS.
# O electron-builder inclui este arquivo sozinho e chama as macros custom* daqui.

!include LogicLib.nsh
!include WinVer.nsh

# Cores do docs/DESIGN.md. NSIS escreve RRGGBB; as mensagens do Windows (COLORREF) escrevem BBGGRR.
!define V_BG 18191D
!define V_TEXT E4E5E9
!define V_DIM A4A8B1
!define V_SUNKEN 101114
!define V_BRAND_BGR 0x503AA6
!define V_SUNKEN_BGR 0x141110

!define MUI_BGCOLOR ${V_BG}
!define MUI_TEXTCOLOR ${V_TEXT}
# Com o tema do Windows, o texto da caixa "Abrir o Vaalet agora" fica preto.
!define MUI_FORCECLASSICCONTROLS

# Pinta os botões, o rodapé e a barra de título, que ficam em todas as telas.
!macro vaaletFrame
  Push $0
  ${If} ${AtLeastBuild} 17763
    # Mesma chamada que o Explorer usa para ter botões escuros. Se o Windows não tiver, os botões ficam claros.
    System::Call 'uxtheme::#135(i 2)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  ${EndIf}
  SetCtlColors $HWNDPARENT ${V_TEXT} ${V_BG}
  !insertmacro vaaletButton 1
  !insertmacro vaaletButton 2
  !insertmacro vaaletButton 3
  # Linhas claras de separação, que não combinam com o fundo escuro. Saem da janela porque o NSIS as mostra de novo.
  !insertmacro vaaletHide 1035
  !insertmacro vaaletHide 1036
  !insertmacro vaaletHide 1045
  # Nome e versão no rodapé.
  GetDlgItem $0 $HWNDPARENT 1256
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1028
  EnableWindow $0 1
  SetCtlColors $0 ${V_DIM} ${V_BG}
  Pop $0
!macroend

!macro vaaletButton ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'uxtheme::SetWindowTheme(p r0, w "DarkMode_Explorer", p 0)'
  SetCtlColors $0 ${V_TEXT} ${V_BG}
!macroend

!macro vaaletHide ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i -100, i 0, i 0, i 0x14)'
!macroend

# Pinta o conteúdo da tela aberta, controle por controle. As telas de início e de fim o próprio MUI pinta.
!macro vaaletPage
  Push $0
  Push $1
  Push $2
  Push $3
  # Ao voltar de uma tela, a anterior ainda existe: a aberta é a última da lista.
  StrCpy $0 0
  StrCpy $1 0
  ${Do}
    FindWindow $1 "#32770" "" $HWNDPARENT $1
    ${If} $1 P= 0
      ${ExitDo}
    ${EndIf}
    StrCpy $0 $1
  ${Loop}
  SetCtlColors $0 ${V_TEXT} ${V_BG}
  System::Call 'user32::GetWindow(p r0, i 5) p .r1'
  ${DoWhile} $1 P<> 0
    System::Call 'user32::GetClassName(p r1, t .r2, i 64)'
    ${If} $2 == "Edit"
      System::Call 'uxtheme::SetWindowTheme(p r1, w "DarkMode_CFD", p 0)'
      SetCtlColors $1 ${V_TEXT} ${V_SUNKEN}
    ${ElseIf} $2 == "msctls_progress32"
      # Sem o tema do Windows a barra aceita cor própria: vinho no fundo dos campos.
      System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
      SendMessage $1 0x409 0 ${V_BRAND_BGR}
      SendMessage $1 0x2001 0 ${V_SUNKEN_BGR}
    ${ElseIf} $2 == "Button"
      System::Call 'user32::GetWindowLong(p r1, i -16) i .r3'
      IntOp $3 $3 & 0xF
      ${If} $3 <= 1
        System::Call 'uxtheme::SetWindowTheme(p r1, w "DarkMode_Explorer", p 0)'
      ${Else}
        # Com o tema do Windows, o texto de opções e molduras fica preto.
        System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
      ${EndIf}
      SetCtlColors $1 ${V_TEXT} ${V_BG}
    ${Else}
      SetCtlColors $1 ${V_TEXT} ${V_BG}
    ${EndIf}
    System::Call 'user32::GetWindow(p r1, i 2) p .r1'
  ${Loop}
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

!ifndef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_GUIINIT vaaletFrame
  Function vaaletFrame
    !insertmacro vaaletFrame
  FunctionEnd

  Function vaaletPage
    !insertmacro vaaletPage
  FunctionEnd

  # A tela da pasta não tem gancho no modelo do electron-builder, mas o Windows chama esta função quando ela abre
  # e a cada letra digitada: por isso só pinta uma vez por tela.
  Var vaaletPainted
  Function .onVerifyInstDir
    Push $0
    FindWindow $0 "#32770" "" $HWNDPARENT
    ${If} $0 P<> $vaaletPainted
      StrCpy $vaaletPainted $0
      # A moldura "Pasta de Destino" é branca, e o texto acima dela já diz o que é o campo.
      GetDlgItem $0 $0 1020
      ShowWindow $0 0
      Call vaaletPage
    ${EndIf}
    Pop $0
  FunctionEnd

  # Atualização pedida pelo app: sem telas. O app abre de novo no fim (--force-run).
  # Fica aqui, e não só no app, para valer também para quem atualiza a partir de uma versão antiga.
  !macro customInit
    ${If} ${isUpdated}
      SetSilent silent
    ${EndIf}
  !macroend

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "Instalar o Vaalet"
    !define MUI_WELCOMEPAGE_TEXT "Preços e atalhos por cima do Path of Exile 2, sem sair do jogo.$\r$\n$\r$\nA instalação leva menos de um minuto. Depois disso, as versões novas chegam pelo próprio app.$\r$\n$\r$\nClique em Próximo para começar."
    !insertmacro MUI_PAGE_WELCOME
    # Vale para a próxima tela, a de escolher para quem instalar.
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW vaaletPage
  !macroend

  !macro customPageAfterChangeDir
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW vaaletPage
  !macroend

  !macro customFinishPage
    Function StartApp
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
    FunctionEnd
    !define MUI_FINISHPAGE_TITLE "Tudo pronto"
    !define MUI_FINISHPAGE_TEXT "O Vaalet foi instalado. Ele fica ao lado do relógio do Windows enquanto você joga.$\r$\n$\r$\nA lista de atalhos está na aba Comandos."
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_TEXT "Abrir o Vaalet agora"
    !define MUI_FINISHPAGE_RUN_FUNCTION StartApp
    !insertmacro MUI_PAGE_FINISH
  !macroend
!else
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.vaaletFrame
  Function un.vaaletFrame
    !insertmacro vaaletFrame
  FunctionEnd

  Function un.vaaletPage
    !insertmacro vaaletPage
  FunctionEnd

  !macro customUnWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "Desinstalar o Vaalet"
    !define MUI_WELCOMEPAGE_TEXT "Isto remove o Vaalet deste computador. Seu histórico de mapas e suas configurações continuam guardados, caso você instale de novo.$\r$\n$\r$\nClique em Próximo para continuar."
    !insertmacro MUI_UNPAGE_WELCOME
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.vaaletPage
  !macroend

  # A tela de progresso do desinstalador também não tem gancho. O primeiro passo dela é ver se o app está aberto:
  # pinta aí e segue com a checagem padrão do electron-builder, que deixa de incluir estas duas linhas sozinha.
  !include getProcessInfo.nsh
  Var pid
  !macro customCheckAppRunning
    ${IfNot} ${Silent}
      Call un.vaaletPage
    ${EndIf}
    !insertmacro IS_POWERSHELL_AVAILABLE
    !insertmacro _CHECK_APP_RUNNING
  !macroend

  # Tira o app da inicialização do Windows. Numa atualização, fica como a pessoa deixou.
  !macro customUnInstall
    ${IfNot} ${isUpdated}
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Vaalet"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Vaalet"
    ${EndIf}
  !macroend

  !macro customUninstallPage
    !define MUI_FINISHPAGE_TITLE "Vaalet removido"
    !define MUI_FINISHPAGE_TEXT "O Vaalet foi removido deste computador."
  !macroend
!endif
