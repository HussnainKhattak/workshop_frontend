const { NextRequest } = require('next/server');

async function test() {
  const formData = new FormData();
  formData.append('file', new Blob([Buffer.from('hello')], { type: 'text/plain' }), 'hello.txt');

  const req = new NextRequest('http://localhost:3000/api/v1/media/upload', {
    method: 'POST',
    body: formData,
  });

  console.log('NextRequest content-type:', req.headers.get('content-type'));
  const blob = await req.blob();
  console.log('blob type:', blob.type);
  console.log('blob size:', blob.size);
}

test();

