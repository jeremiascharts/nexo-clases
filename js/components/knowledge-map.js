/**
   NEXO Interactive SVG Knowledge Map Component
   Renders nodes and edges representing academic relations locally in an SVG.
 */

import { store } from '../store/store.js';

export class KnowledgeMap {
  static show() {
    const state = store.getState();
    const overlayId = 'nexo-knowledge-map-overlay';
    const previousFocus = document.activeElement;
    
    let overlay = document.getElementById(overlayId);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = overlayId;
      overlay.className = 'modal-overlay';
      document.body.appendChild(overlay);
    }

    overlay.innerHTML = `
      <div class="map-fullscreen glass-elevated" role="dialog" aria-modal="true" aria-labelledby="map-title">
        <div class="modal-header">
          <div>
            <h3 class="title-3" id="map-title">Mapa de Conexiones de Conocimiento</h3>
            <span class="caption-meta">Interacciones lógicas entre tus materias, clases y conceptos</span>
          </div>
          <button type="button" class="btn btn-secondary" id="map-close-btn">Cerrar</button>
        </div>
        <div class="map-svg-container" id="map-svg-mount">
          <svg id="knowledge-svg" role="img" aria-label="Relaciones entre materias, clases y conceptos"></svg>
        </div>
      </div>
    `;

    overlay.style.display = 'flex';
    requestAnimationFrame(() => overlay.classList.add('active'));

    const close = () => {
      overlay.classList.remove('active');
      setTimeout(() => {
        overlay.style.display = 'none';
        previousFocus?.focus?.();
      }, 250);
    };

    overlay.querySelector('#map-close-btn').onclick = close;
    overlay.onkeydown = (event) => {
      if (event.key === 'Escape') close();
      if (event.key === 'Tab') {
        event.preventDefault();
        overlay.querySelector('#map-close-btn').focus();
      }
    };
    overlay.onclick = event => { if (event.target === overlay) close(); };
    overlay.querySelector('#map-close-btn').focus();

    // Draw Graph
    this.drawGraph(state);
  }

  static drawGraph(state) {
    const svg = document.getElementById('knowledge-svg');
    if (!svg) return;
    
    // Clear previous contents
    svg.innerHTML = '';

    const width = svg.clientWidth || 800;
    const height = svg.clientHeight || 500;
    
    // Keep nodes touch-legible on phones; larger canvases retain the spacious layout.
    const isCompact = width < 600;
    const layoutWidth = isCompact ? width : Math.max(width, 700);
    const layoutHeight = isCompact ? height : Math.max(height, 550);
    svg.setAttribute('viewBox', `0 0 ${layoutWidth} ${layoutHeight}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    
    const centerX = layoutWidth / 2;
    const centerY = layoutHeight / 2;

    // Compile Nodes
    const nodes = [];
    const nodeIdMap = {};

    // 1. Materias (Center Ring)
    state.materias.forEach(m => {
      const node = { id: m.id, label: m.nombre, type: 'materia', color: `var(--nexo-${m.color})`, symbol: m.icono || '📚' };
      nodes.push(node);
      nodeIdMap[m.id] = node;
    });

    // 2. Clases (Middle Ring)
    state.clases.forEach(c => {
      const node = { id: c.id, label: c.title, type: 'clase', color: 'var(--nexo-accent)', symbol: '👨‍🏫', parentMateriaId: c.materiaId };
      nodes.push(node);
      nodeIdMap[c.id] = node;
    });

    // 3. Conceptos (Outer Ring)
    state.conceptos.forEach(con => {
      const node = { id: con.id, label: con.nombre, type: 'concepto', color: 'var(--nexo-indigo)', symbol: '💡', parentMateriaId: con.materia, parentClaseId: con.clase };
      nodes.push(node);
      nodeIdMap[con.id] = node;
    });

    if (nodes.length === 0) {
      svg.innerHTML = `<text x="${centerX}" y="${centerY}" text-anchor="middle" fill="var(--nexo-muted)" font-size="14">Crea una materia o concepto para iniciar el mapa.</text>`;
      return;
    }

    // Position Nodes in Concentric Circles
    const materias = nodes.filter(n => n.type === 'materia');
    const clases = nodes.filter(n => n.type === 'clase');
    const conceptos = nodes.filter(n => n.type === 'concepto');

    // Radius constants
    const rMateria = Math.min(layoutWidth, layoutHeight) * 0.16;
    const rClase = Math.min(layoutWidth, layoutHeight) * 0.32;
    const rConcepto = Math.min(layoutWidth, layoutHeight) * 0.44;

    // Helper: Position layout items in circle
    const layoutCircle = (items, radius) => {
      items.forEach((item, index) => {
        const angle = (index / items.length) * 2 * Math.PI - Math.PI / 2;
        item.x = centerX + radius * Math.cos(angle);
        item.y = centerY + radius * Math.sin(angle);
      });
    };

    layoutCircle(materias, rMateria || 80);
    layoutCircle(clases, rClase || 160);
    layoutCircle(conceptos, rConcepto || 220);

    // Compile Connections (Edges)
    const edges = [];

    // Clases -> Materias
    clases.forEach(c => {
      if (nodeIdMap[c.parentMateriaId]) {
        edges.push({ source: c, target: nodeIdMap[c.parentMateriaId], id: `edge-${c.id}-${c.parentMateriaId}` });
      }
    });

    // Conceptos -> Clases / Materias
    conceptos.forEach(con => {
      if (con.parentClaseId && nodeIdMap[con.parentClaseId]) {
        edges.push({ source: con, target: nodeIdMap[con.parentClaseId], id: `edge-${con.id}-${con.parentClaseId}` });
      } else if (con.parentMateriaId && nodeIdMap[con.parentMateriaId]) {
        edges.push({ source: con, target: nodeIdMap[con.parentMateriaId], id: `edge-${con.id}-${con.parentMateriaId}` });
      }
    });

    // Draw Edges First (Underneath nodes)
    const edgeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const edgeElementsByNode = new Map();
    edges.forEach(edge => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('id', edge.id);
      line.setAttribute('class', 'map-edge');
      line.setAttribute('x1', edge.source.x);
      line.setAttribute('y1', edge.source.y);
      line.setAttribute('x2', edge.target.x);
      line.setAttribute('y2', edge.target.y);
      edgeGroup.appendChild(line);
      [edge.source.id, edge.target.id].forEach(nodeId => {
        if (!edgeElementsByNode.has(nodeId)) edgeElementsByNode.set(nodeId, []);
        edgeElementsByNode.get(nodeId).push(line);
      });
    });
    svg.appendChild(edgeGroup);

    // Draw Nodes
    const nodeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    nodes.forEach(node => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'map-node');
      g.setAttribute('transform', `translate(${node.x}, ${node.y})`);
      g.setAttribute('data-id', node.id);

      // Node background circle
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      const radius = node.type === 'materia' ? 24 : node.type === 'clase' ? 18 : 14;
      circle.setAttribute('r', radius);
      circle.setAttribute('fill', node.color);
      circle.setAttribute('stroke', 'var(--nexo-surface)');
      circle.setAttribute('stroke-width', '2');
      if (nodes.length <= 80) circle.setAttribute('class', 'map-node-circle-shadow');
      g.appendChild(circle);

      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `${node.type}: ${node.label}`;
      g.appendChild(title);

      // Symbol
      const textSym = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      textSym.setAttribute('y', '5');
      textSym.setAttribute('text-anchor', 'middle');
      textSym.setAttribute('fill', '#FFFFFF');
      textSym.setAttribute('font-size', node.type === 'materia' ? '14' : '10');
      textSym.textContent = node.symbol;
      g.appendChild(textSym);

      // Label text
      const textLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      textLabel.setAttribute('y', radius + 15);
      textLabel.setAttribute('text-anchor', 'middle');
      textLabel.setAttribute('fill', 'var(--nexo-text)');
      textLabel.setAttribute('font-size', '10');
      textLabel.setAttribute('font-weight', node.type === 'materia' ? '700' : '500');
      
      // Truncate label if long
      const maxLen = 14;
      const labelTrunc = node.label.length > maxLen ? node.label.substring(0, maxLen) + '...' : node.label;
      textLabel.textContent = labelTrunc;
      g.appendChild(textLabel);

      nodeGroup.appendChild(g);
    });
    svg.appendChild(nodeGroup);

    // One delegated listener pair replaces two listeners on every SVG node.
    let highlighted = [];
    svg.onpointerover = event => {
      const node = event.target.closest?.('.map-node');
      if (!node || node.contains(event.relatedTarget)) return;
      highlighted.forEach(line => line.classList.remove('highlighted'));
      highlighted = edgeElementsByNode.get(node.dataset.id) || [];
      highlighted.forEach(line => line.classList.add('highlighted'));
    };
    svg.onpointerout = event => {
      const node = event.target.closest?.('.map-node');
      if (!node || node.contains(event.relatedTarget)) return;
      highlighted.forEach(line => line.classList.remove('highlighted'));
      highlighted = [];
    };
  }
}
export default KnowledgeMap;
