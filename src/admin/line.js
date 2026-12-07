/**
 * The line: AI apps on one side, the site on the other, and the pause switch
 * on the wire between them. Green always means "live".
 */
import { Icon } from '@wordpress/components';
import { humanTimeDiff } from '@wordpress/date';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { globe, plus } from '@wordpress/icons';

import {
	AccessSwitch,
	ClientMark,
	accessSummary,
	clientFor,
	connectionKey,
} from './components';

const settings = window.viagentSettings;

// Must match the row height in admin.scss, so wires meet their rows.
const ROW = 60;
const MAX_APPS = 5;

/**
 * Whether a connection made a request in the last two minutes.
 *
 * @param {Object} connection Connection.
 * @return {boolean} Whether it is working now.
 */
export const isWorking = ( connection ) =>
	Boolean( connection.last_used_at ) &&
	Date.now() - new Date( connection.last_used_at ) < 2 * 60 * 1000;

function Wire( { d, state, flowing } ) {
	return (
		<g className={ `viagent-wire is-${ state }` }>
			<path d={ d } />
			{ flowing && <path d={ d } className="viagent-wire__current" /> }
		</g>
	);
}

function lastSeen( connection ) {
	if ( ! connection.last_used_at ) {
		return __( 'Not connected yet', 'viagent' );
	}
	return isWorking( connection )
		? __( 'Working now', 'viagent' )
		: humanTimeDiff( connection.last_used_at );
}

/**
 * @param {Object}                              props
 * @param {Object[]}                            props.connections Connections.
 * @param {Object|null}                         props.state       Global state.
 * @param {() => void}                          props.onToggle    Pause or resume.
 * @param {(id: string, item?: string) => void} props.navigate    Navigate to a screen.
 */
export default function Line( { connections, state, onToggle, navigate } ) {
	const [ active, setActive ] = useState( null );
	const paused = Boolean( state?.paused );
	const apps = connections.slice( 0, MAX_APPS );
	const more = connections.length - apps.length;
	const rows = apps.length + ( more > 0 ? 1 : 0 ) + 1;
	const height = rows * ROW;

	const wire = ( row ) => {
		const y = row * ROW + ROW / 2;
		const middle = height / 2;
		return `M0 ${ y } C50 ${ y } 50 ${ middle } 100 ${ middle }`;
	};
	const isLive = ( app ) => Boolean( app.last_used_at ) && ! paused;
	const isFlowing = ( app ) =>
		isLive( app ) &&
		( isWorking( app ) || active === connectionKey( app ) );
	const trunkLive = apps.some( isLive );

	return (
		<div className={ `viagent-line ${ active ? 'has-active' : '' }` }>
			<ul className="viagent-line__apps">
				{ apps.map( ( app ) => {
					const key = connectionKey( app );
					return (
						<li key={ key }>
							<button
								type="button"
								className={ active === key ? 'is-active' : '' }
								onMouseEnter={ () => setActive( key ) }
								onMouseLeave={ () => setActive( null ) }
								onFocus={ () => setActive( key ) }
								onBlur={ () => setActive( null ) }
								onClick={ () =>
									app.last_used_at
										? navigate( 'connections', key )
										: navigate( 'connect', app.client )
								}
							>
								<ClientMark
									client={ clientFor( app.client ) }
								/>
								<span className="viagent-line__text">
									<strong>{ app.name }</strong>
									<span>{ accessSummary( app ) }</span>
								</span>
								<span
									className={ `viagent-line__seen ${
										app.last_used_at ? '' : 'is-waiting'
									}` }
								>
									{ lastSeen( app ) }
								</span>
							</button>
						</li>
					);
				} ) }
				{ more > 0 && (
					<li>
						<button
							type="button"
							onClick={ () => navigate( 'connections' ) }
						>
							{ sprintf(
								/* translators: %d: number of further connections */
								_n(
									'%d more connection',
									'%d more connections',
									more,
									'viagent'
								),
								more
							) }
						</button>
					</li>
				) }
				<li>
					<button
						type="button"
						className="viagent-line__socket"
						onClick={ () => navigate( 'connect' ) }
					>
						<span className="viagent-mark" aria-hidden="true">
							<Icon icon={ plus } size={ 20 } />
						</span>
						{ apps.length
							? __( 'Connect another app', 'viagent' )
							: __( 'Connect your first app', 'viagent' ) }
					</button>
				</li>
			</ul>

			<svg
				className="viagent-line__wires"
				viewBox={ `0 0 100 ${ height }` }
				style={ { height } }
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				<Wire d={ wire( rows - 1 ) } state="open" />
				{ more > 0 && (
					<Wire
						d={ wire( rows - 2 ) }
						state={ paused ? 'off' : 'live' }
					/>
				) }
				{ apps.map( ( app, index ) => {
					let status = 'open';
					if ( app.last_used_at ) {
						status = paused ? 'off' : 'live';
					}
					return (
						<Wire
							key={ connectionKey( app ) }
							d={ wire( index ) }
							state={ `${ status } ${
								active === connectionKey( app )
									? 'is-active'
									: ''
							}` }
							flowing={ isFlowing( app ) }
						/>
					);
				} ) }
			</svg>

			<AccessSwitch
				paused={ paused }
				disabled={ ! state }
				onToggle={ onToggle }
			/>

			<svg
				className="viagent-line__trunk"
				viewBox="0 0 100 8"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				<Wire
					d="M0 4 L100 4"
					state={ trunkLive ? 'live is-active' : 'open' }
					flowing={ apps.some( isFlowing ) }
				/>
			</svg>

			<a
				className="viagent-line__site"
				href={ settings.siteUrl }
				target="_blank"
				rel="noreferrer"
			>
				<Icon icon={ globe } size={ 24 } />
				<span className="viagent-line__text">
					<strong>{ settings.siteName }</strong>
					<span>{ new URL( settings.siteUrl ).host }</span>
				</span>
				<span className="screen-reader-text">
					{ __( '(opens in a new tab)', 'viagent' ) }
				</span>
			</a>
		</div>
	);
}
