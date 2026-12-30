/**
 * The app starts here, and it starts already dressed.
 *
 * index.html's boot script has set data-route and data-theme before this file
 * is even fetched, so by the time Preact mounts, the page is the right colour
 * and the only thing left to do is fill it. That ordering is the fix for the
 * flash of black, and it is why nothing here touches a custom property.
 */
import { render } from 'preact';
import './styles/index.css';
import { App } from './ui/App.jsx';

render(<App />, document.getElementById('app'));
