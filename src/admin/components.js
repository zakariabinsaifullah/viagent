/**
 * Small shared UI pieces and the words used to describe connections.
 */
import { Button, Icon } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { createContext, useContext, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { check, closeSmall, copy } from '@wordpress/icons';

const settings = window.viagentSettings;

/**
 * Shows a short message at the bottom of the screen.
 * Usage: const toast = useToast(); toast( 'Saved.', { label, onClick } ).
 */
export const ToastContext = createContext( () => {} );
export const useToast = () => useContext( ToastContext );

/**
 * Short tinted monogram standing in for an app logo.
 *
 * @param {Object} props
 * @param {Object} props.client Catalog entry.
 */
export function ClientMark( { client } ) {
	const initials =
		client?.mark ||
		( client?.name || '?' )
			.split( /[\s.]+/ )
			.filter( Boolean )
			.slice( 0, 2 )
			.map( ( word ) => word[ 0 ] )
			.join( '' )
			.toUpperCase();

	return (
		<span
			className={ `viagent-mark ${ initials.length > 2 ? 'is-long' : '' }` }
			style={ { '--mark': client?.color || '#646970' } }
			aria-hidden="true"
		>
			{ initials }
		</span>
	);
}

/**
 * Copy button with a short "Copied" confirmation.
 *
 * @param {Object} props
 * @param {string} props.text    Text to copy.
 * @param {string} props.label   Visible label.
 * @param {string} props.variant Button variant.
 */
export function CopyButton( {
	text,
	label = __( 'Copy', 'viagent' ),
	variant = 'secondary',
} ) {
	const [ copied, setCopied ] = useState( false );
	const ref = useCopyToClipboard( text, () => {
		setCopied( true );
		setTimeout( () => setCopied( false ), 2000 );
	} );

	return (
		<Button
			ref={ ref }
			variant={ variant }
			size="compact"
			icon={ copied ? check : copy }
			className={ `viagent-copy ${ copied ? 'is-copied' : '' }` }
		>
			{ copied ? __( 'Copied', 'viagent' ) : label }
		</Button>
	);
}

/**
 * Code block with a copy button.
 *
 * @param {Object} props
 * @param {string} props.code    Code.
 * @param {string} props.caption Caption shown above (e.g. file name).
 */
export function CodeBlock( { code, caption } ) {
	return (
		<div className="viagent-code">
			<div className="viagent-code__bar">
				<span>{ caption }</span>
				<CopyButton text={ code } variant="primary" />
			</div>
			<pre>
				<code>{ code }</code>
			</pre>
		</div>
	);
}

/**
 * Single-line value with a copy button (URLs, keys).
 *
 * @param {Object} props
 * @param {string} props.label Label.
 * @param {string} props.value Value.
 * @param {string} props.help  Optional note below the value.
 */
export function CopyField( { label, value, help } ) {
	return (
		<div className="viagent-field">
			<span className="viagent-field__label">{ label }</span>
			<div className="viagent-field__row">
				<code>{ value }</code>
				<CopyButton text={ value } />
			</div>
			{ help && <p className="viagent-muted">{ help }</p> }
		</div>
	);
}

/**
 * Small label for states that need to stand out.
 *
 * @param {Object}  props
 * @param {string}  props.tone     "neutral" | "live" | "hold" | "stop".
 * @param {Element} props.children Content.
 */
export function Badge( { tone = 'neutral', children } ) {
	return <span className={ `viagent-badge is-${ tone }` }>{ children }</span>;
}

/**
 * Screen heading with optional actions.
 *
 * @param {Object}  props
 * @param {string}  props.title       Title.
 * @param {string}  props.description Description.
 * @param {Element} props.actions     Actions.
 */
export function ScreenHeader( { title, description, actions } ) {
	return (
		<div className="viagent-screen-header">
			<div>
				<h2>{ title }</h2>
				{ description && <p>{ description }</p> }
			</div>
			{ actions }
		</div>
	);
}

/**
 * A few either/or choices shown side by side (native radio buttons).
 *
 * @param {Object}                  props
 * @param {string}                  props.label    Accessible name.
 * @param {string}                  props.value    Selected value.
 * @param {Object[]}                props.options  Options: { value, label }.
 * @param {(value: string) => void} props.onChange Change handler.
 */
export function Segmented( { label, value, options, onChange } ) {
	const name = useId();
	return (
		<fieldset className="viagent-segmented">
			<legend className="screen-reader-text">{ label }</legend>
			{ options.map( ( option ) => (
				<label key={ option.value } htmlFor={ name + option.value }>
					<input
						type="radio"
						id={ name + option.value }
						name={ name }
						checked={ value === option.value }
						onChange={ () => onChange( option.value ) }
					/>
					<span>{ option.label }</span>
				</label>
			) ) }
		</fieldset>
	);
}

/**
 * The switch that lets AI apps through to the site, or stops them.
 *
 * @param {Object}     props
 * @param {boolean}    props.paused   Whether access is paused.
 * @param {boolean}    props.disabled Disabled while the state loads.
 * @param {() => void} props.onToggle Toggle handler.
 */
export function AccessSwitch( { paused, disabled, onToggle } ) {
	return (
		<button
			type="button"
			role="switch"
			className="viagent-switch"
			aria-checked={ ! paused }
			disabled={ disabled }
			onClick={ onToggle }
		>
			<span className="viagent-switch__track" aria-hidden="true">
				<span className="viagent-switch__knob" />
			</span>
			<span className="viagent-switch__label">
				{ paused
					? __( 'AI access paused', 'viagent' )
					: __( 'AI access on', 'viagent' ) }
			</span>
		</button>
	);
}

/**
 * Placeholder rows shown while a list loads.
 *
 * @param {Object} props
 * @param {number} props.rows Number of rows.
 */
export function Skeleton( { rows = 3 } ) {
	return (
		<div className="viagent-skeleton" role="status">
			<span className="screen-reader-text">
				{ __( 'Loading…', 'viagent' ) }
			</span>
			{ Array.from( { length: rows }, ( _, index ) => (
				<div key={ index } aria-hidden="true" />
			) ) }
		</div>
	);
}

/**
 * What a connection can and can't do. Mirrors Policy and the `draft_safe`
 * flags in PHP: drafts-only also blocks comments, order updates and coupons.
 *
 * @param {string}  level     Access level.
 * @param {boolean} draftOnly Whether the connection is limited to drafts.
 * @return {Object[]} List of { text, allowed }.
 */
function abilitiesFor( level, draftOnly ) {
	const writes = level !== 'read';
	const live = writes && ! draftOnly;
	const list = [
		{
			text: __( 'Read posts, pages, media and comments', 'viagent' ),
			allowed: true,
		},
		{
			text: __( 'Write drafts and upload images', 'viagent' ),
			allowed: writes,
		},
		{
			text: __( 'Publish, edit live pages and delete', 'viagent' ),
			allowed: live,
		},
		{
			text: __( 'Reply to and moderate comments', 'viagent' ),
			allowed: live,
		},
	];
	if ( settings.store ) {
		list.push(
			{
				text: __( 'See orders and sales reports', 'viagent' ),
				allowed: level === 'admin',
			},
			{
				text: __( 'Update orders and create coupons', 'viagent' ),
				allowed: level === 'admin' && live,
			}
		);
	}
	list.push( {
		text: __( 'Manage plugins, themes, users or settings', 'viagent' ),
		allowed: false,
	} );
	return list;
}

/**
 * The can/can't list for an access level.
 *
 * @param {Object}  props
 * @param {string}  props.level     Access level.
 * @param {boolean} props.draftOnly Whether the connection is limited to drafts.
 */
export function AbilityList( { level, draftOnly } ) {
	return (
		<ul className="viagent-abilities">
			{ abilitiesFor( level, draftOnly ).map( ( { text, allowed } ) => (
				<li key={ text } className={ allowed ? 'is-allowed' : '' }>
					<Icon icon={ allowed ? check : closeSmall } size={ 20 } />
					<span className="screen-reader-text">
						{ allowed
							? __( 'Can:', 'viagent' )
							: __( 'Can’t:', 'viagent' ) }
					</span>
					<span>{ text }</span>
				</li>
			) ) }
		</ul>
	);
}

/**
 * One short phrase for what a connection may do.
 *
 * @param {Object} connection Connection.
 * @return {string} Summary.
 */
export function accessSummary( connection ) {
	if ( connection.access_level === 'read' ) {
		return __( 'Can only read', 'viagent' );
	}
	if ( connection.access_level === 'admin' ) {
		return connection.draft_only
			? __( 'Writes drafts, sees orders', 'viagent' )
			: __( 'Publishes and manages orders', 'viagent' );
	}
	return connection.draft_only
		? __( 'Writes drafts', 'viagent' )
		: __( 'Writes and publishes', 'viagent' );
}

/**
 * Catalog entry for a client slug, with a neutral fallback.
 *
 * @param {string} slug Client slug.
 * @return {Object} Catalog entry.
 */
export function clientFor( slug ) {
	return (
		settings.clients.find( ( client ) => client.slug === slug ) || {
			name: slug || __( 'AI app', 'viagent' ),
			mark: 'AI',
		}
	);
}

/**
 * Unique key for a connection (keys and sign-ins have separate IDs).
 *
 * @param {Object} connection Connection.
 * @return {string} Key.
 */
export const connectionKey = ( connection ) =>
	`${ connection.type }-${ connection.id }`;
