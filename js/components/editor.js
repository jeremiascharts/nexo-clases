/**
   NEXO Rich Notes Editor Component
   A clean, custom content-editable editor with standard styling tools.
 */

export class DebouncedClassSave {
  constructor({ classId, initialContent = '', onSave, delay = 700 }) {
    this.classId = classId;
    this.lastSavedContent = initialContent;
    this.onSave = onSave;
    this.delay = delay;
    this.pendingContent = null;
    this.timer = null;
  }

  schedule(content) {
    this.pendingContent = content;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delay);
  }

  flush(content = this.pendingContent) {
    clearTimeout(this.timer);
    this.timer = null;
    this.pendingContent = null;
    if (content == null || content === this.lastSavedContent) return false;
    this.lastSavedContent = content;
    this.onSave(this.classId, content);
    return true;
  }

}

export class Editor {
  constructor({ containerId, classId, initialContent = '', onSave, onPending = () => {} }) {
    this.container = document.getElementById(containerId);
    this.classId = classId;
    this.initialContent = initialContent;
    this.onPending = onPending;
    this.saver = new DebouncedClassSave({ classId, initialContent, onSave });
    this.handleContextExit = event => {
      if (event.type === 'nexo:before-class-change' && event.detail?.fromId !== this.classId) return;
      this.save();
      this.destroy();
    };
    
    this.render();
    this.setupListeners();
  }

  setupListeners() {
    this.editorBody = this.container.querySelector('.nexo-editor-body');
    
    // Auto-save on input with short debounce
    this.editorBody.addEventListener('input', () => {
      this.onPending();
      this.saver.schedule(this.editorBody.innerHTML);
    });

    // Formatting button listeners
    this.container.querySelectorAll('.editor-tool-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const action = btn.getAttribute('data-action');
        const param = btn.getAttribute('data-param') || null;
        this.executeAction(action, param);
      });
    });

    // Handle Copy/Paste to sanitize HTML or preserve basic formats
    this.editorBody.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.originalEvent || e).clipboardData.getData('text/plain');
      document.execCommand('insertText', false, text);
    });

    window.addEventListener('nexo:before-class-change', this.handleContextExit);
    window.addEventListener('nexo:before-navigation', this.handleContextExit);
    window.addEventListener('nexo:before-render', this.handleContextExit);
  }

  executeAction(action, param) {
    if (action === 'heading1') {
      document.execCommand('formatBlock', false, '<h1>');
    } else if (action === 'heading2') {
      document.execCommand('formatBlock', false, '<h2>');
    } else if (action === 'paragraph') {
      document.execCommand('formatBlock', false, '<p>');
    } else if (action === 'insertTable') {
      const tableHtml = '<table class="editor-table"><tr><th>Encabezado 1</th><th>Encabezado 2</th></tr><tr><td>Fila 1 Col 1</td><td>Fila 1 Col 2</td></tr></table>';
      document.execCommand('insertHTML', false, tableHtml);
    } else if (action === 'insertCode') {
      const selection = window.getSelection().toString();
      const codeHtml = `<pre class="editor-code"><code>${selection || 'código aquí'}</code></pre>`;
      document.execCommand('insertHTML', false, codeHtml);
    } else if (action === 'insertHR') {
      document.execCommand('insertHorizontalRule');
    } else {
      document.execCommand(action, false, param);
    }
    
    this.editorBody.focus();
    this.save();
  }

  save() {
    return this.saver.flush(this.editorBody.innerHTML);
  }

  destroy() {
    window.removeEventListener('nexo:before-class-change', this.handleContextExit);
    window.removeEventListener('nexo:before-navigation', this.handleContextExit);
    window.removeEventListener('nexo:before-render', this.handleContextExit);
  }

  render() {
    this.container.innerHTML = `
      <div class="nexo-editor">
        <div class="nexo-editor-toolbar" role="toolbar" aria-label="Formato de apuntes">
          <button type="button" class="editor-tool-btn" data-action="heading1" title="Título" aria-label="Título nivel 1">H1</button>
          <button type="button" class="editor-tool-btn" data-action="heading2" title="Subtítulo" aria-label="Título nivel 2">H2</button>
          <button type="button" class="editor-tool-btn" data-action="paragraph" title="Párrafo">P</button>
          <button type="button" class="editor-tool-btn" data-action="bold" title="Negrita"><b>B</b></button>
          <button type="button" class="editor-tool-btn" data-action="italic" title="Cursiva"><i>I</i></button>
          <button type="button" class="editor-tool-btn" data-action="insertUnorderedList" title="Lista con viñetas">• Lista</button>
          <button type="button" class="editor-tool-btn" data-action="insertOrderedList" title="Lista numerada">1. Lista</button>
          <button type="button" class="editor-tool-btn" data-action="formatBlock" data-param="blockquote" title="Cita">“ ”</button>
          <button type="button" class="editor-tool-btn" data-action="insertCode" title="Código">&lt;/&gt;</button>
          <button type="button" class="editor-tool-btn" data-action="insertTable" title="Tabla">Tabla</button>
          <button type="button" class="editor-tool-btn" data-action="insertHR" title="Línea divisoria">—</button>
          <button type="button" class="editor-tool-btn" data-action="undo" title="Deshacer" aria-label="Deshacer">↶</button>
          <button type="button" class="editor-tool-btn" data-action="redo" title="Rehacer" aria-label="Rehacer">↷</button>
        </div>
        <div class="nexo-editor-body" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Apuntes de la clase" spellcheck="true">
          ${this.initialContent || '<p>Comienza a escribir tus apuntes aquí...</p>'}
        </div>
      </div>
    `;
  }
}
export default Editor;
