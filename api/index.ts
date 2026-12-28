import * as ReactPkg from 'react';
import * as ReactJsxRuntimePkg from 'react/jsx-runtime';
import * as ReactDomPkg from 'react-dom';
import * as ReactDomServerPkg from 'react-dom/server';
import * as ReactRouterPkg from 'react-router';
import * as ReactRouterNodePkg from '@react-router/node';
import * as ReactRouterExpressPkg from '@react-router/express';
import app from '../server.ts';

// Retain non-eliminable static references so Vercel Node File Trace (@vercel/nft)
// and serverless bundlers always include React & React Router SSR runtime deps
// required dynamically by build/server/index.js.
Object.defineProperty(app, '__gmgVercelSsrRuntime', {
  value: Object.freeze([
    Boolean(ReactPkg.createElement),
    Boolean(ReactJsxRuntimePkg.jsx),
    Boolean(ReactDomPkg.createPortal),
    Boolean(ReactDomServerPkg.renderToPipeableStream),
    Boolean(ReactRouterPkg.ServerRouter),
    Boolean(ReactRouterNodePkg.createReadableStreamFromReadable),
    Boolean(ReactRouterExpressPkg.createRequestHandler),
  ]),
  enumerable: false,
  configurable: true,
});

export default app;
