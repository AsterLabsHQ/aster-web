import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/planning-teams'
import {
  Checkbox,
  Description,
  FormGroup,
  Input,
  RadioGroup,
  SearchSelect,
  Stack,
} from '@aster/ui'
import type { Team } from './api'
import { teamChoices, type TeamChoices } from './choices'
import type { Problem, useTeamEditor } from './data'

type Editor = ReturnType<typeof useTeamEditor>

function visibilityOptions(t: ReturnType<typeof useMessages>) {
  return [
    {
      value: 'members',
      label: t('teamForMembers'),
      description: t('teamMembersHint'),
    },
    { value: 'spaces', label: t('teamForSpaces') },
  ] as const
}

function SavedTeam({ team, choices }: { team: Team; choices: TeamChoices }) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  function names(label: string, items: readonly string[]) {
    return t('teamSavedList', {
      label,
      names: items.length ? list.format(items) : t('historyEmpty'),
    })
  }
  return (
    <FormGroup label={t('teamSaved')}>
      <Description>
        {t('teamSavedDetails', {
          name: team.name,
          status: t(team.active ? 'teamActive' : 'teamInactive'),
          visibility: t(
            team.visibility === 'members' ? 'teamForMembers' : 'teamForSpaces',
          ),
        })}
      </Description>
      <Description>
        {names(t('teamPeople'), choices.memberIds.names(team.memberIds))}
      </Description>
      <Description>
        {names(
          t('teamDepartments'),
          choices.departmentIds.names(team.departmentIds),
        )}
      </Description>
      <Description>
        {names(t('shellSpaces'), choices.spaceIds.names(team.spaceIds))}
      </Description>
    </FormGroup>
  )
}

function teamLists(
  t: ReturnType<typeof useMessages>,
  problem: Problem | undefined,
) {
  return [
    {
      key: 'memberIds',
      label: t('teamPeople'),
      placeholder: t('teamChoosePeople'),
      search: t('gridFilterPeople'),
      error:
        problem === 'roster'
          ? t('teamRosterRequired')
          : problem === 'members'
            ? t('teamMembersInvalid')
            : undefined,
    },
    {
      key: 'departmentIds',
      label: t('teamDepartments'),
      placeholder: t('teamChooseDepartments'),
      search: t('teamSearchDepartments'),
      hint: t('teamDepartmentHint'),
      error:
        problem === 'departments' ? t('teamDepartmentsInvalid') : undefined,
    },
    {
      key: 'spaceIds',
      label: t('shellSpaces'),
      placeholder: t('teamChooseSpaces'),
      search: t('teamSearchSpaces'),
      hint: t('teamSpaceHint'),
      error: problem === 'spaces' ? t('teamSpacesInvalid') : undefined,
    },
  ] as const
}

export function TeamFields({ editor }: { editor: Editor }) {
  const t = useMessages()
  const { form, directory, change, failure, pending, firstFocus } = editor
  if (!form || !directory) return null
  const { draft, base, review } = form
  const problem = failure?.reason
  const nameError =
    problem === 'required'
      ? t('placeNameRequired')
      : problem === 'name'
        ? t('textMost', { most: 120 })
        : undefined
  const choices = teamChoices(directory, {
    inactive: (name) => t('teamInactiveEntry', { name }),
    within: (parent, name) => t('teamDepartmentPath', { parent, name }),
    missingMember: t('teamUnavailablePerson'),
    missingDepartment: t('teamUnavailableDepartment'),
    missingSpace: t('teamUnavailableSpace'),
  })

  function picker(field: ReturnType<typeof teamLists>[number]) {
    const { key, label, placeholder, search, error } = field
    const { items, selected } = choices.pick(key, draft[key])
    return (
      <Stack key={key} className="gap-1">
        <SearchSelect
          multiple
          allowClear
          label={label}
          placeholder={placeholder}
          items={items}
          value={selected}
          onValueChange={(next) => {
            change({ [key]: next.map(({ id }) => id) })
          }}
          disabled={pending}
          error={error}
          focusRequest={error !== undefined ? failure : undefined}
          labels={{
            search,
            empty: t('gridNoMatches'),
            searching: t('gridSearching'),
            failed: t('searchFailed'),
            clear: t('gridClearSelection'),
            overflowText: (count) => t('gridMore', { count }),
            overflowLabel: (count) =>
              key === 'memberIds'
                ? t('avatarOverflow', { count })
                : t('gridMoreLabel', { count }),
          }}
        />
        {'hint' in field && <Description>{field.hint}</Description>}
      </Stack>
    )
  }

  return (
    <>
      <Input
        label={t('teamName')}
        value={draft.name}
        onChange={(name) => {
          change({ name })
        }}
        error={nameError}
        focusRequest={
          nameError !== undefined ? failure : review ? base : firstFocus
        }
      />
      {teamLists(t, problem).map(picker)}
      <RadioGroup<Team['visibility']>
        label={t('teamVisibility')}
        value={draft.visibility}
        disabled={pending}
        onValueChange={(visibility) => {
          change({ visibility })
        }}
        options={visibilityOptions(t)}
      />
      {base && (
        <Checkbox
          label={t('teamActive')}
          checked={draft.active}
          disabled={pending}
          onCheckedChange={(active) => {
            change({ active })
          }}
        />
      )}
      {review && base && <SavedTeam team={base} choices={choices} />}
    </>
  )
}
