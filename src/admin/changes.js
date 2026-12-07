/**
 * How AI activity is described and undone, shared by Overview and Activity.
 */
import { Button, Icon } from '@wordpress/components';
import { dateI18n, getSettings, humanTimeDiff } from '@wordpress/date';
import { __, sprintf } from '@wordpress/i18n';
import {
	caution,
	comment,
	pencil,
	plus,
	seen,
	tag,
	trash,
	undo,
	upload,
} from '@wordpress/icons';

import { api } from './api';
import { Badge, useToast } from './components';
import { ConfirmDialog } from './dialog';

/**
 * Icon and wording per kind of tool, matched on the start of its name.
 */
const KINDS = [
	{
		test: /^create_/,
		icon: plus,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Created by %s', 'viagent' ), app ),
	},
	{
		test: /^assign_terms/,
		icon: tag,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Categories or tags changed by %s', 'viagent' ), app ),
	},
	{
		test: /^(update|set)_/,
		icon: pencil,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Updated by %s', 'viagent' ), app ),
	},
	{
		test: /^delete_/,
		icon: trash,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Deleted by %s', 'viagent' ), app ),
	},
	{
		test: /^restore_/,
		icon: undo,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Restored by %s', 'viagent' ), app ),
	},
	{
		test: /^upload_/,
		icon: upload,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Uploaded by %s', 'viagent' ), app ),
	},
	{ test: /^(reply|moderate)_/, icon: comment },
	{
		test: /^(get|list|search|find)_/,
		icon: seen,
		text: ( app ) =>
			/* translators: %s: app name */
			sprintf( __( 'Read by %s', 'viagent' ), app ),
	},
];

const kindOf = ( item ) => KINDS.find( ( { test } ) => test.test( item.tool ) );

const ACRONYMS = { seo: 'SEO', acf: 'ACF', wc: 'WooCommerce' };

/**
 * "update_seo" → "Update SEO".
 *
 * @param {string} tool Tool name.
 * @return {string} Label.
 */
export function humanizeTool( tool ) {
	const text = tool
		.split( /_+/ )
		.map( ( word ) => ACRONYMS[ word ] || word )
		.join( ' ' );
	return text.charAt( 0 ).toUpperCase() + text.slice( 1 );
}

/**
 * App name, plus the program it used when that isn't obvious from the name.
 *
 * @param {Object} item Activity item.
 * @return {string} App.
 */
function appName( item ) {
	const { connection, agent } = item;
	if (
		! agent ||
		( connection || '' ).toLowerCase().includes( agent.toLowerCase() )
	) {
		return connection;
	}
	return sprintf(
		/* translators: 1: connection name, 2: program name, e.g. curl */
		__( '%1$s via %2$s', 'viagent' ),
		connection,
		agent
	);
}

function describe( item, kind ) {
	const app = appName( item );
	if ( ! item.object ) {
		/* translators: %s: app name */
		return sprintf( __( 'by %s', 'viagent' ), app );
	}
	// A failed call changed nothing, so don't say "Updated by…".
	if ( item.status === 'ok' && kind?.text ) {
		return kind.text( app );
	}
	return sprintf(
		/* translators: 1: action, e.g. "Update post", 2: app name */
		__( '%1$s, requested by %2$s', 'viagent' ),
		humanizeTool( item.tool ),
		app
	);
}

/**
 * One thing an AI app did.
 *
 * @param {Object}                 props
 * @param {Object}                 props.item     Activity item.
 * @param {boolean}                props.clock    Show the time of day instead of "2 days ago".
 * @param {(item: Object) => void} props.onUndo   Undo handler.
 * @param {Element}                props.children Extra controls at the end.
 */
export function ChangeRow( { item, clock = false, onUndo, children } ) {
	const failed = item.status !== 'ok';
	const kind = kindOf( item );
	const { formats } = getSettings();

	return (
		<div
			className={ `viagent-change ${ failed ? 'is-failed' : '' } ${
				item.reverted_at ? 'is-undone' : ''
			}` }
		>
			<span className="viagent-change__icon" aria-hidden="true">
				<Icon
					icon={ failed ? caution : kind?.icon || pencil }
					size={ 20 }
				/>
			</span>
			<div className="viagent-change__main">
				{ item.object ? (
					<a href={ item.object.url }>{ item.object.title }</a>
				) : (
					<strong>{ humanizeTool( item.tool ) }</strong>
				) }
				<span>{ describe( item, kind ) }</span>
			</div>
			{ item.site && <Badge>{ item.site }</Badge> }
			{ failed && (
				<Badge tone="stop">{ __( 'Failed', 'viagent' ) }</Badge>
			) }
			{ item.reverted_at && <Badge>{ __( 'Undone', 'viagent' ) }</Badge> }
			<time
				dateTime={ item.created_at }
				title={ dateI18n( formats.datetime, item.created_at ) }
			>
				{ clock
					? dateI18n( formats.time, item.created_at )
					: humanTimeDiff( item.created_at ) }
			</time>
			<div className="viagent-change__actions">
				{ item.can_revert && (
					<Button
						variant="tertiary"
						size="compact"
						icon={ undo }
						onClick={ () => onUndo( item ) }
					>
						{ __( 'Undo', 'viagent' ) }
					</Button>
				) }
				{ children }
			</div>
		</div>
	);
}

/**
 * Asks before undoing a change, because undoing can trash or restore content.
 *
 * @param {Object}     props
 * @param {Object}     props.item    Activity item.
 * @param {() => void} props.onClose Close handler.
 * @param {() => void} props.onDone  Called after the change was undone.
 */
export function UndoModal( { item, onClose, onDone } ) {
	const toast = useToast();
	const kind = kindOf( item );

	return (
		<ConfirmDialog
			title={ __( 'Undo this change?', 'viagent' ) }
			confirmLabel={ __( 'Undo change', 'viagent' ) }
			onClose={ onClose }
			onConfirm={ async () => {
				await api.revert( item.id );
				toast( __( 'The change was undone.', 'viagent' ) );
				onDone();
			} }
		>
			<div className="viagent-modal__subject">
				<Icon icon={ kind?.icon || pencil } size={ 20 } />
				<span>
					<strong>
						{ item.object?.title || humanizeTool( item.tool ) }
					</strong>
					<span>{ describe( item, kind ) }</span>
				</span>
				<time dateTime={ item.created_at }>
					{ humanTimeDiff( item.created_at ) }
				</time>
			</div>
			<p>{ item.undo_label }</p>
		</ConfirmDialog>
	);
}
