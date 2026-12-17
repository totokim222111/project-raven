// Build-time extension inside WebGLRenderer r187. Upload into Three's own cache.
this.prepareXRBuffers = function (indices, vertices) {
  function update(list, target, binding) {
    let previous, changed = false;
    try {
      for (const attribute of list) {
        const data = attribute.isInterleavedBufferAttribute ? attribute.data : attribute;
        if (attributes.get(data)?.version === data.version) continue;
        if (!changed) { previous = _gl.getParameter(binding); changed = true; }
        attributes.update(data, target);
      }
    } finally {
      if (changed) _gl.bindBuffer(target, previous);
    }
  }
  update(indices, _gl.ELEMENT_ARRAY_BUFFER, _gl.ELEMENT_ARRAY_BUFFER_BINDING);
  update(vertices, _gl.ARRAY_BUFFER, _gl.ARRAY_BUFFER_BINDING);
};
