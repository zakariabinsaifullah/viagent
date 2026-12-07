/**
 * Activity: everything AI apps did, grouped by day, with undo.
 */
import { Button, Notice } from '@wordpress/components';
import { dateI18n, getSettings } from '@wordpress/date';
import { useCallback, useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown } from '@wordpress/icons';

import { api } from '../api';
import { ChangeRow, UndoModal, humanizeTool } from '../changes';
import { ScreenHeader, Segmented, Skeleton } from '../components';

const DAY = 24 * 60 * 60 * 1000;

const FILTERS = [
	{ value: 'changes', label: __( 'Changes', 'viagent' ) },
	{ value: '', label: __( 'Everything', 'viagent' ) },
	{ value: 'error', label: __( 'Errors', 'viagent' ) },
];

/**
 * Splits activity (newest first) into days in the site's time zone.
 *
 * @param {Object[]} items Activity items.
 * @return {Object[]} List of { id, label, items }.
 */
function byDay( items ) {
	const day = ( date ) => dateI18n( 'Y-m-d', date );
	const labels = {
		[ day( new Date( Date.now() - DAY ) ) ]: __( 'Yesterday', 'viagent' ),
		[ day( new Date() ) ]: __( 'Today', 'viagent' ),
	};
	const days = [];
	items.forEach( ( item ) => {
		const id = day( item.created_at );
		if ( days[ days.length - 1 ]?.id !== id ) {
			days.push( {
				id,
				label:
					labels[ id ] ||
					dateI18n( getSettings().formats.date, item.created_at ),
				items: [],
			} );
		}
		days[ days.length - 1 ].items.push( item );
	} );
	return days;
}

function Details( { item } ) {
	const entries = Object.entries( item.arguments || {} );
	return (
		<div className="viagent-details-box">
			{ item.message && (
				<p className="viagent-error-text">{ item.message }</p>
			) }
			{ entries.length > 0 && (
				<dl>
					{ entries.map( ( [ key, value ] ) => (
						<div key={ key }>
							<dt>{ humanizeTool( key ) }</dt>
							<dd>
								{ typeof value === 'object'
									? JSON.stringify( value, null, 2 )
									: String( value ) }
							</dd>
						</div>
					) ) }
				</dl>
			) }
			<p className="viagent-muted">
				{ item.agent
					? sprintf(
							/* translators: 1: tool name, 2: program name, 3: duration in ms */
							__(
								'Tool %1$s, called by %2$s, took %3$d ms',
								'viagent'
							),
							item.tool,
							item.agent,
							item.duration_ms
						)
					: sprintf(
							/* translators: 1: tool name, 2: duration in ms */
							__( 'Tool %1$s, took %2$d ms', 'viagent' ),
							item.tool,
							item.duration_ms
						) }
			</p>
		</div>
	);
}

function emptyText( status ) {
	if ( status === 'error' ) {
		return __( 'No errors. Everything AI apps tried worked.', 'viagent' );
	}
	return status === 'changes'
		? __(
				'When an AI app changes something on your site, it shows up here.',
				'viagent'
			)
		: __(
				'When an AI app reads or changes something on your site, it shows up here.',
				'viagent'
			);
}

export default function Activity() {
	const [ page, setPage ] = useState( 1 );
	const [ status, setStatus ] = useState( 'changes' );
	const [ data, setData ] = useState( null );
	const [ loading, setLoading ] = useState( true );
	const [ open, setOpen ] = useState( null );
	const [ undoing, setUndoing ] = useState( null );
	const [ error, setError ] = useState( null );

	// Returns a cancel function, so a slow earlier request can't replace a newer one.
	const load = useCallback( () => {
		let current = true;
		setLoading( true );
		api.listActivity( page, status )
			.then( ( result ) => {
				if ( current ) {
					setData( { ...result, status } );
					setError( null );
				}
			} )
			.catch( ( e ) => current && setError( e.message ) )
			.finally( () => current && setLoading( false ) );
		return () => {
			current = false;
		};
	}, [ page, status ] );

	useEffect( () => load(), [ load ] );

	const goTo = ( next ) => {
		setPage( next );
		window.scrollTo( 0, 0 );
	};

	return (
		<>
			<ScreenHeader
				title={ __( 'Activity', 'viagent' ) }
				description={ __(
					'Everything AI apps did on your site in the last 90 days. You can undo most content changes.',
					'viagent'
				) }
				actions={
					<Segmented
						label={ __( 'Show', 'viagent' ) }
						value={ status }
						options={ FILTERS }
						onChange={ ( value ) => {
							setPage( 1 );
							setStatus( value );
						} }
					/>
				}
			/>

			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }

			{ ! data && loading && (
				<section className="viagent-panel">
					<Skeleton rows={ 6 } />
				</section>
			) }

			<div
				className={ `viagent-days ${ loading ? 'is-loading' : '' }` }
				aria-busy={ loading }
			>
				{ data?.items.length === 0 && (
					<section className="viagent-panel viagent-empty">
						<p>{ emptyText( data.status ) }</p>
					</section>
				) }

				{ byDay( data?.items || [] ).map( ( day ) => (
					<section key={ day.id } className="viagent-day">
						<h3>{ day.label }</h3>
						<div className="viagent-panel">
							{ day.items.map( ( item ) => (
								<div key={ item.id }>
									<ChangeRow
										item={ item }
										clock
										onUndo={ setUndoing }
									>
										<Button
											className="viagent-chevron"
											size="compact"
											icon={ chevronDown }
											label={ __( 'Details', 'viagent' ) }
											aria-expanded={ open === item.id }
											onClick={ () =>
												setOpen(
													open === item.id
														? null
														: item.id
												)
											}
										/>
									</ChangeRow>
									{ open === item.id && (
										<Details item={ item } />
									) }
								</div>
							) ) }
						</div>
					</section>
				) ) }
			</div>

			{ data?.total_pages > 1 && (
				<div className="viagent-pagination">
					<Button
						variant="secondary"
						disabled={ page <= 1 || loading }
						accessibleWhenDisabled
						onClick={ () => goTo( page - 1 ) }
					>
						{ __( 'Newer', 'viagent' ) }
					</Button>
					<span>
						{ sprintf(
							/* translators: 1: page, 2: total pages */
							__( 'Page %1$d of %2$d', 'viagent' ),
							page,
							data.total_pages
						) }
					</span>
					<Button
						variant="secondary"
						disabled={ page >= data.total_pages || loading }
						accessibleWhenDisabled
						onClick={ () => goTo( page + 1 ) }
					>
						{ __( 'Older', 'viagent' ) }
					</Button>
				</div>
			) }

			{ undoing && (
				<UndoModal
					item={ undoing }
					onClose={ () => setUndoing( null ) }
					onDone={ load }
				/>
			) }
		</>
	);
}
