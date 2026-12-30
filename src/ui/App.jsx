import { boardIdFromUrl } from '../data/session.js';
import { Portal } from './portal/Portal.jsx';
import { BoardPage } from './board/BoardPage.jsx';
import { Gate } from './Gate.jsx';
import { Toast } from './bits/Toast.jsx';
import './App.css';

/**
 * Two pages, one decision, already made.
 *
 * index.html worked out which of these this is before the first paint and
 * wrote it onto <html data-route>. Reading the URL again here gives the same
 * answer — this is not a second source of truth, it is the same question asked
 * by the half of the app that can hold a component.
 *
 * There is no router library. There are two routes and one of them is a
 * prefix match; a router would be more code than the regex it wraps.
 */
export function App() {
  const boardId = boardIdFromUrl();
  return (
    <>
      {boardId ? <BoardPage id={boardId} /> : <Portal />}
      <Gate />
      <Toast />
    </>
  );
}
