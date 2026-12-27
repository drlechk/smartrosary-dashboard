const languages = ['en', 'de', 'pl', 'fr', 'es', 'pt'];
const labels = {
  searchImage: ['Search by name or file', 'Bildname oder Datei suchen', 'Szukaj nazwy lub pliku', 'Rechercher un nom ou un fichier', 'Buscar por nombre o archivo', 'Pesquisar por nome ou ficheiro'],
  noImage: ['No matching images', 'Keine passenden Bilder', 'Brak pasujących obrazów', 'Aucune image correspondante', 'No hay imágenes coincidentes', 'Nenhuma imagem encontrada'],
  imageStored: ['Image saved on the rosary.', 'Bild auf dem Rosary gespeichert.', 'Obraz zapisano na różańcu.', 'Image enregistrée sur le chapelet.', 'Imagen guardada en el rosario.', 'Imagem guardada no terço.'],
  imageAgain: ['Save the last image assignment again', 'Letzte Bildzuordnung erneut speichern', 'Zapisz ponownie ostatnie przypisanie obrazu', 'Enregistrer à nouveau la dernière image attribuée', 'Volver a guardar la última asignación de imagen', 'Guardar novamente a última atribuição de imagem'],
  scheduleStored: ['Schedule saved on the rosary.', 'Zeitplan auf dem Rosary gespeichert.', 'Plan zapisano na różańcu.', 'Calendrier enregistré sur le chapelet.', 'Calendario guardado en el rosario.', 'Calendário guardado no terço.'],
  confirmSingle: [
    'Save these dates and this mystery for this intention only?',
    'Zeitraum und Geheimnis nur für dieses Anliegen speichern?',
    'Zapisać te daty i tajemnicę tylko dla tej intencji?',
    'Enregistrer ces dates et ce mystère pour cette seule intention ?',
    '¿Guardar estas fechas y este misterio solo para esta intención?',
    'Guardar estas datas e este mistério apenas para esta intenção?'
  ],
  checkSingle: [
    'Update not verified. Reconnect and check the schedule.',
    'Änderung nicht bestätigt. Bitte erneut verbinden und den Zeitplan prüfen.',
    'Nie potwierdzono zmiany. Połącz się ponownie i sprawdź harmonogram.',
    'Modification non confirmée. Reconnectez-vous et vérifiez le calendrier.',
    'Cambio sin confirmar. Vuelve a conectarte y comprueba el calendario.',
    'Alteração por confirmar. Volte a ligar e verifique o calendário.'
  ],
  saveBeforeRefresh: [
    "Save schedule changes to the Rosary before refreshing? Cancel keeps your draft open.",
    "Änderungen am Zeitplan vor dem Aktualisieren auf dem Rosary speichern? Mit „Abbrechen“ bleibt dein Entwurf im Planer.",
    "Zapisać zmiany harmonogramu na różańcu przed odświeżeniem? Wybierz „Anuluj”, aby zachować wersję roboczą.",
    "Enregistrer les modifications du calendrier sur le chapelet avant d’actualiser ? « Annuler » conserve votre brouillon.",
    "¿Guardar los cambios del calendario en el rosario antes de actualizar? «Cancelar» conserva el borrador.",
    "Guardar as alterações do calendário no rosário antes de atualizar? «Cancelar» mantém o rascunho.",
  ],
  verifySchedule: [
    "Could not verify the saved schedule. Your draft is still open.",
    "Der gespeicherte Zeitplan ließ sich nicht bestätigen. Dein Entwurf bleibt im Planer.",
    "Nie udało się potwierdzić zapisu harmonogramu. Wersja robocza pozostaje otwarta.",
    "Impossible de vérifier le calendrier enregistré. Votre brouillon reste ouvert.",
    "No se pudo verificar el calendario guardado. Se conserva el borrador.",
    "Não foi possível verificar o calendário guardado. O rascunho continua aberto.",
  ],
  verifyList: [
    "Deletion not confirmed. Reconnect and check the list before trying again.",
    "Löschen nicht bestätigt. Verbinde den Rosary erneut und prüfe vor einem weiteren Versuch die Liste.",
    "Brak potwierdzenia usunięcia. Połącz się ponownie i sprawdź listę przed kolejną próbą.",
    "Suppression non confirmée. Reconnectez-vous et vérifiez la liste avant de réessayer.",
    "Eliminación sin confirmar. Vuelve a conectarte y revisa la lista antes de intentarlo de nuevo.",
    "Eliminação sem confirmação. Volte a ligar-se e verifique a lista antes de tentar novamente."
  ],
  deleted: [
    "Selection deleted. Reconnect after the rosary restarts.",
    "Auswahl gelöscht. Verbinde den Rosary nach dem Neustart erneut.",
    "Usunięto zaznaczone intencje. Połącz się ponownie po restarcie różańca.",
    "Sélection supprimée. Reconnectez-vous après le redémarrage du chapelet.",
    "Selección eliminada. Vuelve a conectarte cuando se reinicie el rosario.",
    "Seleção eliminada. Volte a ligar-se após o reinício do rosário."
  ],
  multi: ['Select multiple','Mehrere auswählen','Zaznacz kilka','Sélection multiple','Selección múltiple','Selecionar várias'],
  deleteSelection: [
    "Select the intentions to delete. The rosary will restart once. Reconnect afterwards.",
    "Wähle die Anliegen aus, die du löschen möchtest. Der Rosary startet danach einmal neu. Verbinde ihn anschließend wieder.",
    "Zaznacz intencje do usunięcia. Różaniec uruchomi się ponownie jeden raz. Następnie połącz się jeszcze raz.",
    "Sélectionnez les intentions à supprimer. Le chapelet redémarrera une seule fois. Reconnectez-vous ensuite.",
    "Selecciona las intenciones que quieres eliminar. El rosario se reiniciará una sola vez. Después, vuelve a conectarte.",
    "Selecione as intenções a eliminar. O rosário irá reiniciar uma só vez. Volte a ligar-se em seguida."
  ],
  heading: ['Intentions Editor', 'Anliegen-Editor', 'Edytor intencji', 'Éditeur d’intentions', 'Editor de intenciones', 'Editor de intenções'],
  add: ['Add entry', 'Eintrag hinzufügen', 'Dodaj wpis', 'Ajouter une entrée', 'Añadir entrada', 'Adicionar entrada'],
  original: ['Original text', 'Originaltext', 'Tekst źródłowy', 'Texte original', 'Texto original', 'Texto original'],
  preset: ['Load preset…', 'Vorlage laden…', 'Wczytaj zestaw…', 'Charger un modèle…', 'Cargar plantilla…', 'Carregar modelo…'],
  open: ['Open local file', 'Lokale Datei öffnen', 'Otwórz plik lokalny', 'Ouvrir un fichier local', 'Abrir archivo local', 'Abrir ficheiro local'],
  revert: ['Show device entries', 'Geräteeinträge anzeigen', 'Pokaż wpisy z urządzenia', 'Afficher les entrées de l’appareil', 'Mostrar entradas del dispositivo', 'Mostrar entradas do dispositivo'],
  entries: ['Entries', 'Einträge', 'Wpisy', 'Entrées', 'Entradas', 'Entradas'],
  up: ['Move up', 'Nach oben', 'Przenieś w górę', 'Monter', 'Subir', 'Subir'],
  down: ['Move down', 'Nach unten', 'Przenieś w dół', 'Descendre', 'Bajar', 'Descer'],
  remove: ['Delete entry', 'Eintrag löschen', 'Usuń wpis', 'Supprimer l’entrée', 'Eliminar entrada', 'Eliminar entrada'],
  title: ['Title', 'Titel', 'Tytuł', 'Titre', 'Título', 'Título'],
  desc: ['Description', 'Beschreibung', 'Opis', 'Description', 'Descripción', 'Descrição'],
  strength: ['Word breaking', 'Silbentrennung', 'Dzielenie wyrazów', 'Césure', 'División de palabras', 'Hifenização'],
  suggest: ['Suggest line breaks', 'Umbrüche vorschlagen', 'Zaproponuj podział wierszy', 'Proposer des sauts de ligne', 'Sugerir saltos de línea', 'Sugerir quebras de linha'],
  undo: ['Undo line breaks', 'Umbrüche zurücknehmen', 'Cofnij podział wierszy', 'Annuler les sauts de ligne', 'Deshacer saltos de línea', 'Desfazer quebras de linha'],
  preview: ['Preview', 'Vorschau', 'Podgląd', 'Aperçu', 'Vista previa', 'Pré-visualização'],
  intention: ['Intention', 'Anliegen', 'Intencja', 'Intention', 'Intención', 'Intenção'],
  json: ['Save JSON', 'JSON speichern', 'Zapisz JSON', 'Enregistrer JSON', 'Guardar JSON', 'Guardar JSON'],
  bin: ['Download BIN', 'BIN herunterladen', 'Pobierz BIN', 'Télécharger BIN', 'Descargar BIN', 'Transferir BIN'],
  upload: ['Upload to device', 'Auf Gerät übertragen', 'Wyślij na urządzenie', 'Envoyer à l’appareil', 'Enviar al dispositivo', 'Enviar para o dispositivo'],
  hint: [
    'Changes stay local until uploaded. Save the schedule separately above.',
    'Änderungen bleiben bis zur Übertragung lokal. Den Zeitplan oben separat speichern.',
    'Zmiany pozostają lokalne do momentu wysłania. Harmonogram zapisz osobno powyżej.',
    'Les modifications restent locales jusqu’à l’envoi. Enregistrez le calendrier séparément ci-dessus.',
    'Los cambios son locales hasta el envío. Guarda la programación por separado arriba.',
    'As alterações são locais até ao envio. Guarde o calendário separadamente acima.'
  ],
  local: ['Local draft', 'Lokaler Entwurf', 'Szkic lokalny', 'Brouillon local', 'Borrador local', 'Rascunho local'],
  discard: ['Discard local changes?', 'Lokale Änderungen verwerfen?', 'Odrzucić lokalne zmiany?', 'Abandonner les modifications locales ?', '¿Descartar cambios locales?', 'Descartar alterações locais?'],
  delete: ['Remove this entry from the draft?', 'Diesen Eintrag aus dem Entwurf löschen?', 'Usunąć wpis ze szkicu?', 'Supprimer cette entrée du brouillon ?', '¿Eliminar la entrada del borrador?', 'Eliminar esta entrada do rascunho?'],
  invalid: ['Invalid intentions file (up to 32 entries).', 'Ungültige Anliegendatei (maximal 32 Einträge).', 'Nieprawidłowy plik intencji (maks. 32 wpisy).', 'Fichier d’intentions invalide (32 entrées maximum).', 'Archivo de intenciones no válido (máximo 32 entradas).', 'Ficheiro de intenções inválido (máximo de 32 entradas).'],
  full: ['Too large for the device', 'Zu groß für das Gerät', 'Za duże dla urządzenia', 'Trop volumineux pour l’appareil', 'Demasiado grande para el dispositivo', 'Demasiado grande para o dispositivo'],
  dirty: ['Save the schedule first.', 'Zuerst den Zeitplan speichern.', 'Najpierw zapisz harmonogram.', 'Enregistrez d’abord le calendrier.', 'Guarda primero la programación.', 'Guarde primeiro o calendário.'],
  months: ["Use the months and years from the package in the planner? Each intention covers its entire month. Choose the mystery and decade yourself. Cancel to add without dates.", "Monate und Jahre aus dem Paket in den Zeitplan übernehmen? Jedes Anliegen gilt für den ganzen Monat. Geheimnis und Gesätz wählst du selbst. Mit „Abbrechen“ fügst du die Anliegen ohne Termine hinzu.", "Czy wpisać miesiące i lata z pakietu do harmonogramu? Każda intencja obejmie cały miesiąc. Tajemnicę i dziesiątkę wybierasz samodzielnie. Wybierz „Anuluj”, aby dodać bez dat.", "Utiliser les mois et les années du pack dans le calendrier ? Chaque intention couvre son mois entier. Choisissez le mystère et la dizaine. Annulez pour ajouter sans dates.", "¿Usar los meses y años del paquete en el calendario? Cada intención cubre todo su mes. Elige el misterio y la decena. Cancela para añadir sin fechas.", "Usar os meses e anos do pacote no calendário? Cada intenção abrange o mês inteiro. Escolha o mistério e a dezena. Cancele para adicionar sem datas."],
  appendBlocked: ['Reconnect with current firmware to add packages safely.', 'Verbinde den Rosenkranz mit aktueller Firmware erneut, um Pakete sicher hinzuzufügen.', 'Aby bezpiecznie dodać pakiety, połącz ponownie różaniec z aktualnym oprogramowaniem.', 'Reconnectez le chapelet avec le micrologiciel à jour pour ajouter des packs.', 'Vuelve a conectar el rosario con el firmware actualizado para añadir paquetes.', 'Volte a ligar o terço com o firmware atualizado para adicionar pacotes.'],
  append: ["Add these intentions and restart? Existing intentions and dates will stay unchanged.", "Anliegen hinzufügen und neu starten? Bestehende Anliegen und Termine bleiben erhalten.", "Dodać intencje i uruchomić ponownie? Dotychczasowe intencje i daty pozostaną bez zmian.", "Ajouter les intentions et redémarrer ? Les intentions et dates existantes seront conservées.", "¿Añadir las intenciones y reiniciar? Se conservan las intenciones y fechas existentes.", "Adicionar as intenções e reiniciar? As intenções e datas atuais serão mantidas."],
  confirm: [
    'Replace all intentions on the device? The schedule stays in slot order. The rosary will restart.',
    'Alle Anliegen auf dem Gerät ersetzen? Der Zeitplan bleibt an die Positionen gebunden. Der Rosenkranz startet neu.',
    'Zastąpić wszystkie intencje na urządzeniu? Harmonogram pozostanie przypisany do pozycji. Różaniec uruchomi się ponownie.',
    'Remplacer toutes les intentions de l’appareil ? Le calendrier reste lié aux positions. Le chapelet redémarrera.',
    '¿Reemplazar todas las intenciones del dispositivo? El calendario sigue asociado a las posiciones. El rosario se reiniciará.',
    'Substituir todas as intenções no dispositivo? O calendário mantém as posições. O rosário vai reiniciar.'
  ],
  legacy: [
    'Old firmware. This overwrites the entire intentions partition. Update the firmware to avoid this. Continue?',
    'Ältere Firmware. Die gesamte Anliegenpartition wird überschrieben. Ein Firmware-Update verhindert das. Fortfahren?',
    'Starsze oprogramowanie. Cała partycja intencji zostanie nadpisana. Zaktualizuj oprogramowanie, aby tego uniknąć. Kontynuować?',
    'Ancien micrologiciel. Toute la partition des intentions sera écrasée. Mettez le micrologiciel à jour pour éviter cela. Continuer ?',
    'Firmware antiguo. Se sobrescribirá toda la partición de intenciones. Actualiza el firmware para evitarlo. ¿Continuar?',
    'Firmware antigo. Toda a partição de intenções será substituída. Atualize o firmware para evitar isto. Continuar?'
  ],
  sending: ['Uploading intentions…', 'Anliegen werden übertragen…', 'Wysyłanie intencji…', 'Envoi des intentions…', 'Enviando intenciones…', 'A enviar intenções…'],
  sent: ['Sent. Reconnect after restart to verify.', 'Übertragen. Nach dem Neustart zur Kontrolle erneut verbinden.', 'Wysłano. Po restarcie połącz ponownie, aby sprawdzić.', 'Envoyé. Reconnectez-vous après le redémarrage pour vérifier.', 'Enviado. Vuelve a conectar tras el reinicio para verificar.', 'Enviado. Volte a ligar após o reinício para verificar.'],
  unavailable: ['Line breaks unavailable.', 'Umbruchvorschläge nicht verfügbar.', 'Podział wierszy niedostępny.', 'Sauts de ligne indisponibles.', 'Saltos de línea no disponibles.', 'Quebras de linha indisponíveis.'],
  failed: ['Upload failed. Reconnect and verify the entries.', 'Übertragung fehlgeschlagen. Erneut verbinden und Einträge prüfen.', 'Błąd wysyłania. Połącz ponownie i sprawdź wpisy.', 'Échec de l’envoi. Reconnectez-vous et vérifiez les entrées.', 'Error de envío. Vuelve a conectar y revisa las entradas.', 'Falha no envio. Volte a ligar e verifique as entradas.'],
};

export function intentionLabel(language, key) {
  return labels[key][languages.indexOf(language)] ?? labels[key][0];
}
