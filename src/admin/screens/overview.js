/**
 * Overview: who can reach the site, what needs attention, what changed, and
 * things to ask for.
 */
import { Button, Icon } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { humanTimeDiff } from '@wordpress/date';
import { useCallback, useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { caution, copy } from '@wordpress/icons';

import { api } from '../api';
import { ChangeRow, UndoModal } from '../changes';
import { Skeleton, useToast } from '../components';
import Hire from '../hire';
import Line, { isWorking } from '../line';

const settings = window.viagentSettings;
const REFRESH = 20000;
const TASKS_SHOWN = 5;

/**
 * The ready-made tasks as a message people can paste into any AI app.
 */
const MESSAGES = {
	site_overview: __(
		'Look around my site and suggest three things you could help me with.',
		'viagent'
	),
	write_blog_post: __(
		'Write a blog post about [topic] in the style of my other posts. Save it as a draft.',
		'viagent'
	),
	improve_page: __(
		'Read my [page name] page and suggest improvements. Don’t change anything yet.',
		'viagent'
	),
	seo_audit: __(
		'Find pages with weak or missing SEO and tell me which to fix first.',
		'viagent'
	),
	fix_missing_alt_text: __(
		'Find images without alt text and write descriptions for them.',
		'viagent'
	),
	content_ideas: __(
		'Look at what I’ve published and plan my next four weeks of posts.',
		'viagent'
	),
	moderate_comments: __(
		'Go through the comments waiting for approval and draft replies.',
		'viagent'
	),
	store_report: __(
		'How is my store doing? Include sales, open orders and low stock.',
		'viagent'
	),
	add_product: __(
		'Add a draft product: [name, price and a short description].',
		'viagent'
	),
};

function Task( { prompt } ) {
	const toast = useToast();
	const message = MESSAGES[ prompt.name ] || prompt.description;
	const ref = useCopyToClipboard(
		sprintf(
			/* translators: 1: site name, 2: what to do */
			__(
				'Use the tools from my WordPress site “%1$s”. %2$s',
				'viagent'
			),
			settings.siteName,
			message
		),
		() => toast( __( 'Copied. Paste it into your AI app.', 'viagent' ) )
	);

	return (
		<li>
			<button type="button" ref={ ref } className="viagent-task">
				<span>
					<strong>{ prompt.title }</strong>
					<span>{ message }</span>
				</span>
				<Icon icon={ copy } size={ 20 } />
				<span className="screen-reader-text">
					{ __( 'Copy message', 'viagent' ) }
				</span>
			</button>
		</li>
	);
}

function headline( state, connections ) {
	if ( state?.paused ) {
		return __( 'AI access is paused', 'viagent' );
	}
	const connected = connections.filter( ( c ) => c.last_used_at );
	const working = connected.filter( isWorking );
	if ( working.length === 1 ) {
		return sprintf(
			/* translators: %s: app name */
			__( '%s is working on your site', 'viagent' ),
			working[ 0 ].name
		);
	}
	if ( working.length ) {
		return sprintf(
			/* translators: %d: number of apps */
			_n(
				'%d AI app is working on your site',
				'%d AI apps are working on your site',
				working.length,
				'viagent'
			),
			working.length
		);
	}
	if ( connected.length ) {
		return sprintf(
			/* translators: %d: number of connected apps */
			_n(
				'%d AI app can work on your site',
				'%d AI apps can work on your site',
				connected.length,
				'viagent'
			),
			connected.length
		);
	}
	return __( 'No AI apps are connected yet', 'viagent' );
}

function subline( state, connections ) {
	if ( state?.paused ) {
		return __(
			'Connected apps can’t reach your site until you switch access back on.',
			'viagent'
		);
	}
	if ( connections.some( isWorking ) ) {
		return __( 'Changes show up below as they happen.', 'viagent' );
	}
	// Connections refresh while the page is open; the state doesn't.
	const [ latest ] = [
		state?.last_activity,
		...connections.map( ( connection ) => connection.last_used_at ),
	]
		.filter( Boolean )
		.sort()
		.reverse();
	if ( latest ) {
		return sprintf(
			/* translators: %s: relative time, e.g. "2 days ago" */
			__( 'Last activity %s.', 'viagent' ),
			humanTimeDiff( latest )
		);
	}
	return __(
		'It takes about a minute. Everything an app does is logged here, and you can undo content changes.',
		'viagent'
	);
}

export default function Overview( { state, navigate, onTogglePaused } ) {
	const [ connections, setConnections ] = useState( null );
	const [ activity, setActivity ] = useState( null );
	const [ health, setHealth ] = useState( null );
	const [ prompts, setPrompts ] = useState( null );
	const [ allTasks, setAllTasks ] = useState( false );
	const [ undoing, setUndoing ] = useState( null );

	// On failure keep what is on screen; only the first load falls back to empty.
	const refresh = useCallback( () => {
		api.listConnections()
			.then( setConnections )
			.catch( () => setConnections( ( current ) => current || [] ) );
		api.listActivity( 1, 'changes' )
			.then( ( data ) => setActivity( data.items.slice( 0, 6 ) ) )
			.catch( () => setActivity( ( current ) => current || [] ) );
	}, [] );

	useEffect( () => {
		refresh();
		api.getHealth()
			.then( setHealth )
			.catch( () => {} );
		api.listPrompts()
			.then( ( list ) =>
				setPrompts( list.filter( ( p ) => p.enabled && p.available ) )
			)
			.catch( () => setPrompts( [] ) );

		const timer = setInterval( () => {
			if ( ! document.hidden ) {
				refresh();
			}
		}, REFRESH );
		return () => clearInterval( timer );
	}, [ refresh ] );

	const attention = [];
	( connections || [] )
		.filter( ( connection ) => ! connection.last_used_at )
		.forEach( ( connection ) =>
			attention.push( {
				id: `waiting-${ connection.type }-${ connection.id }`,
				text: sprintf(
					/* translators: %s: connection name */
					__( '%s is set up but hasn’t connected yet.', 'viagent' ),
					connection.name
				),
				action: __( 'Show me how to finish', 'viagent' ),
				onClick: () => navigate( 'connect', connection.client ),
			} )
		);
	( health?.checks || [] )
		.filter(
			( check ) =>
				[ 'warning', 'critical' ].includes( check.status ) &&
				check.id !== 'paused'
		)
		.forEach( ( check ) =>
			attention.push( {
				id: check.id,
				text: `${ check.label }: ${ check.message }`,
				action: __( 'How to fix it', 'viagent' ),
				onClick: () => navigate( 'settings' ),
			} )
		);
	if ( state?.allow_permanent_delete ) {
		attention.push( {
			id: 'permanent-delete',
			text: __(
				'Permanent deletion is allowed. AI apps can delete things you can’t get back.',
				'viagent'
			),
			action: __( 'Review', 'viagent' ),
			onClick: () => navigate( 'settings' ),
		} );
	}

	return (
		<div className="viagent-overview">
			<section className="viagent-panel viagent-status">
				{ connections === null || state === null ? (
					<Skeleton rows={ 4 } />
				) : (
					<>
						<h2>{ headline( state, connections ) }</h2>
						<p>{ subline( state, connections ) }</p>
						<Line
							connections={ connections }
							state={ state }
							onToggle={ onTogglePaused }
							navigate={ navigate }
						/>
					</>
				) }
			</section>

			{ attention.length > 0 && (
				<ul
					className="viagent-attention"
					aria-label={ __( 'Needs your attention', 'viagent' ) }
				>
					{ attention.map( ( item ) => (
						<li key={ item.id }>
							<Icon icon={ caution } size={ 20 } />
							<span>{ item.text }</span>
							<Button variant="link" onClick={ item.onClick }>
								{ item.action }
							</Button>
						</li>
					) ) }
				</ul>
			) }

			<div className="viagent-overview__grid">
				<section className="viagent-panel">
					<div className="viagent-panel__header">
						<h3>{ __( 'Recent changes', 'viagent' ) }</h3>
						{ activity?.length > 0 && (
							<Button
								variant="link"
								onClick={ () => navigate( 'activity' ) }
							>
								{ __( 'View all', 'viagent' ) }
							</Button>
						) }
					</div>
					{ activity === null && <Skeleton rows={ 4 } /> }
					{ activity?.length === 0 && (
						<p className="viagent-panel__empty">
							{ __(
								'When an AI app changes something, it shows up here with an Undo button.',
								'viagent'
							) }
						</p>
					) }
					{ ( activity || [] ).map( ( item ) => (
						<ChangeRow
							key={ item.id }
							item={ item }
							onUndo={ setUndoing }
						/>
					) ) }
				</section>

				{ prompts?.length > 0 && (
					<section className="viagent-tasks">
						<h3>{ __( 'Things to ask for', 'viagent' ) }</h3>
						<p className="viagent-muted">
							{ __(
								'Click one to copy it, then paste it into your AI app.',
								'viagent'
							) }
						</p>
						<ul>
							{ prompts
								.slice( 0, allTasks ? undefined : TASKS_SHOWN )
								.map( ( prompt ) => (
									<Task
										key={ prompt.name }
										prompt={ prompt }
									/>
								) ) }
						</ul>
						{ prompts.length > TASKS_SHOWN && (
							<Button
								variant="link"
								aria-expanded={ allTasks }
								onClick={ () => setAllTasks( ! allTasks ) }
							>
								{ allTasks
									? __( 'Show fewer', 'viagent' )
									: sprintf(
											/* translators: %d: number of tasks */
											__( 'Show all %d', 'viagent' ),
											prompts.length
										) }
							</Button>
						) }
					</section>
				) }
			</div>

			<Hire />

			{ undoing && (
				<UndoModal
					item={ undoing }
					onClose={ () => setUndoing( null ) }
					onDone={ refresh }
				/>
			) }
		</div>
	);
}
