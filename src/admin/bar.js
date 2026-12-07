/**
 * Top bar: logo, sections, the pause switch and the way into the wizard.
 */
import { Button } from '@wordpress/components';
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { closeSmall, plus } from '@wordpress/icons';

import { AccessSwitch } from './components';

/**
 * A V whose right arm is the access switch; its knob follows the real one.
 * Same drawing as .wordpress-org/icon.svg.
 */
function Logo() {
	return (
		<svg
			className="viagent-logo"
			viewBox="0 0 64 64"
			width="32"
			height="32"
			fill="none"
			strokeWidth="15"
			strokeLinecap="round"
			aria-hidden="true"
		>
			<rect width="64" height="64" rx="15" />
			<path d="M47 17 32 47" stroke="#fff" strokeOpacity="0.47" />
			<path d="M17 17 32 47" stroke="#fff" />
			<circle cx="47" cy="17" r="7.5" fill="#fff" />
		</svg>
	);
}

/**
 * Section links with one underline that slides to the current section.
 *
 * @param {Object}     props
 * @param {Object[]}   props.tabs     Sections: { id, label, count }.
 * @param {string}     props.screen   Current screen.
 * @param {() => void} props.onSelect Called when a link is clicked.
 */
function Sections( { tabs, screen, onSelect } ) {
	const nav = useRef();
	const [ line, setLine ] = useState( null );

	useLayoutEffect( () => {
		const measure = () => {
			const link = nav.current.querySelector( '[aria-current]' );
			setLine(
				link && { left: link.offsetLeft, width: link.offsetWidth }
			);
			return link;
		};
		const link = measure();
		if ( link ) {
			// Keep the current section in view when the links scroll sideways.
			nav.current.scrollLeft =
				link.offsetLeft -
				( nav.current.clientWidth - link.offsetWidth ) / 2;
		}

		// Fonts, the connection count and the window can all change link widths.
		const observer = new window.ResizeObserver( measure );
		observer.observe( nav.current );
		nav.current
			.querySelectorAll( 'a' )
			.forEach( ( item ) => observer.observe( item ) );
		return () => observer.disconnect();
	}, [ screen ] );

	return (
		<nav ref={ nav } aria-label={ __( 'Viagent sections', 'viagent' ) }>
			{ tabs.map( ( { id, label, count } ) => (
				<a
					key={ id }
					href={ `#/${ id }` }
					aria-current={ id === screen ? 'page' : undefined }
					onClick={ onSelect }
				>
					<span>
						{ label }
						{ count > 0 && (
							<span className="viagent-bar__count">
								{ count }
							</span>
						) }
					</span>
				</a>
			) ) }
			{ line && <i style={ line } aria-hidden="true" /> }
		</nav>
	);
}

/**
 * @param {Object}               props
 * @param {Object[]}             props.tabs           Sections.
 * @param {string}               props.screen         Current screen.
 * @param {Object|null}          props.state          Global state.
 * @param {() => void}           props.onSelect       Called when a section is clicked.
 * @param {(id: string) => void} props.navigate       Navigate to a screen.
 * @param {() => void}           props.onTogglePaused Pause or resume.
 */
export default function Bar( {
	tabs,
	screen,
	state,
	onSelect,
	navigate,
	onTogglePaused,
} ) {
	return (
		<header
			className={ `viagent-bar ${ state?.paused ? 'is-paused' : '' }` }
		>
			<div className="viagent-bar__inner">
				<h1>
					<a href="#/overview" onClick={ onSelect }>
						<Logo />
						{ __( 'Viagent', 'viagent' ) }
					</a>
				</h1>
				<Sections
					tabs={ tabs }
					screen={ screen }
					onSelect={ onSelect }
				/>
				<div className="viagent-bar__end">
					{ /* Overview has the big switch on the line itself. */ }
					{ state && screen !== 'overview' && (
						<AccessSwitch
							paused={ state.paused }
							onToggle={ onTogglePaused }
						/>
					) }
					{ screen === 'connect' && (
						<Button
							variant="secondary"
							icon={ closeSmall }
							onClick={ () => navigate( 'overview' ) }
						>
							{ __( 'Exit setup', 'viagent' ) }
						</Button>
					) }
					{ screen && screen !== 'connect' && (
						<Button
							variant="primary"
							icon={ plus }
							onClick={ () => navigate( 'connect' ) }
						>
							{ __( 'Connect an app', 'viagent' ) }
						</Button>
					) }
				</div>
			</div>
		</header>
	);
}
