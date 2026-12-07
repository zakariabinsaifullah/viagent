/**
 * Viagent admin app.
 */
import { Notice, Snackbar } from '@wordpress/components';
import {
	createRoot,
	useCallback,
	useEffect,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { api } from './api';
import Bar from './bar';
import { ToastContext } from './components';
import Activity from './screens/activity';
import Connect from './screens/connect';
import Connections from './screens/connections';
import Overview from './screens/overview';
import Settings from './screens/settings';
import Tools from './screens/tools';
import './admin.scss';

const TABS = [
	{ id: 'overview', label: __( 'Overview', 'viagent' ) },
	{ id: 'connections', label: __( 'Connections', 'viagent' ) },
	{ id: 'activity', label: __( 'Activity', 'viagent' ) },
	{ id: 'tools', label: __( 'Tools', 'viagent' ) },
	{ id: 'settings', label: __( 'Settings', 'viagent' ) },
];

// The connect wizard has its own button instead of a tab.
const SCREENS = [ 'connect', ...TABS.map( ( tab ) => tab.id ) ];

function currentScreen() {
	const id = window.location.hash.replace( /^#\/?/, '' );
	return SCREENS.includes( id ) ? id : null;
}

function App() {
	const [ screen, setScreen ] = useState( currentScreen() );
	const [ target, setTarget ] = useState( null );
	const [ state, setState ] = useState( null );
	const [ error, setError ] = useState( null );
	const [ message, setMessage ] = useState( null );

	const toast = useCallback(
		( text, action ) => setMessage( { id: Date.now(), text, action } ),
		[]
	);

	useEffect( () => {
		const onHash = () => setScreen( currentScreen() );
		window.addEventListener( 'hashchange', onHash );
		return () => window.removeEventListener( 'hashchange', onHash );
	}, [] );

	useEffect( () => {
		api.getState()
			.then( ( result ) => {
				setState( result );
				setError( null );
				// First visit: send new users straight to the wizard.
				setScreen(
					( current ) =>
						current ||
						( result.connections ? 'overview' : 'connect' )
				);
			} )
			.catch( ( e ) => setError( e.message ) );
	}, [ screen ] );

	// `item` is what to open there: a connection key, or an app slug in the wizard.
	const navigate = ( id, item = null ) => {
		setTarget( item );
		window.location.hash = `/${ id }`;
		window.scrollTo( 0, 0 );
	};

	const setPaused = async ( paused ) => {
		setState( ( current ) => ( { ...current, paused } ) );
		try {
			setState( await api.updateSettings( { paused } ) );
			toast(
				paused
					? __(
							'AI access paused. No app can reach your site.',
							'viagent'
						)
					: __( 'AI access is on.', 'viagent' ),
				paused && {
					label: __( 'Resume', 'viagent' ),
					onClick: () => setPaused( false ),
				}
			);
		} catch ( e ) {
			setState( ( current ) => ( { ...current, paused: ! paused } ) );
			toast( e.message );
		}
	};
	const togglePaused = () => setPaused( ! state.paused );

	return (
		<ToastContext.Provider value={ toast }>
			<Bar
				tabs={ TABS.map( ( tab ) => ( {
					...tab,
					count: tab.id === 'connections' ? state?.connections : 0,
				} ) ) }
				screen={ screen }
				state={ state }
				onSelect={ () => setTarget( null ) }
				navigate={ navigate }
				onTogglePaused={ togglePaused }
			/>

			<main className="viagent-app">
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				{ screen === 'overview' && (
					<Overview
						state={ state }
						navigate={ navigate }
						onTogglePaused={ togglePaused }
					/>
				) }
				{ screen === 'connect' && (
					<Connect navigate={ navigate } helpSlug={ target } />
				) }
				{ screen === 'connections' && (
					<Connections
						navigate={ navigate }
						openKey={ target }
						onChange={ () => api.getState().then( setState ) }
					/>
				) }
				{ screen === 'tools' && <Tools /> }
				{ screen === 'activity' && <Activity /> }
				{ screen === 'settings' && (
					<Settings
						state={ state }
						onStateChange={ setState }
						onTogglePaused={ togglePaused }
					/>
				) }
			</main>

			<div className="viagent-toast">
				{ message && (
					<Snackbar
						key={ message.id }
						actions={ message.action ? [ message.action ] : [] }
						onRemove={ () =>
							setMessage( ( current ) =>
								current?.id === message.id ? null : current
							)
						}
					>
						{ message.text }
					</Snackbar>
				) }
			</div>
		</ToastContext.Provider>
	);
}

const root = document.getElementById( 'viagent-root' );
if ( root ) {
	createRoot( root ).render( <App /> );
}
