import { program } from '../afterglow/renderer.js';

// Draw the source on the left of the wipe, in the splat camera and framebuffer.
export function reference(gl, surface) {
  const { handle, uniforms } = program(
    gl,
    `#version 300 es
    ${surface.poseSource}
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    uniform mat3 view;
    uniform vec3 eye;
    uniform vec2 scale;
    out vec3 n;
    void main(){
      vec3 pos=position, norm=normal;
      if(poseRows>0)poseVertex(gl_VertexID,pos,norm);
      vec3 p=view*(pos-eye);
      gl_Position=vec4(p.xy*scale,p.z-.5,p.z);
      n=view*norm;
    }`,
    `#version 300 es
    precision highp float;
    in vec3 n;
    out vec4 color;
    void main(){
      vec3 normal=normalize(n);
      float diffuse=max(0.,dot(normal,normalize(vec3(-.55,.85,-.6))));
      float rim=pow(1.-abs(normal.z),3.);
      color=vec4(vec3(.84,.86,.92)*(.24+.77*diffuse)+vec3(.19,.22,.3)*rim,1.);
    }`,
  );
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = [0, 1].map((i) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    return buffer;
  });
  gl.bindVertexArray(null);
  let count = 0;
  function upload({ positions, normals }) {
    count = positions.length / 3;
    buffers.forEach((buffer, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, i ? normals : positions, gl.STATIC_DRAW);
    });
  }
  function draw({ view, eye, focal }, split, step) {
    const { width, height } = gl.canvas;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, Math.round(width * split), height);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0.045, 0.052, 0.08, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(handle);
    surface.bindPose(uniforms, step);
    gl.uniformMatrix3fv(uniforms.view, false, view);
    gl.uniform3fv(uniforms.eye, eye);
    gl.uniform2f(uniforms.scale, (2 * focal * height) / width, 2 * focal);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
  }
  return { upload, draw };
}
