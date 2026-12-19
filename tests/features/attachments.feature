@mail @attachments
Feature: The files an email carries
  As a tester of a site
  I want to check the files of an email
  So that I know the site sends the right ones

  Scenario: A report with two files, a copy, a blind copy and a Reply-To
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I fill in "Copy to" with "copy@example.org"
    And I check "Notes (text)"
    And I check "Report (PDF)"
    And I press "Send the report"
    Then I should see "We sent the report to visitor@example.org."
    And an email to "copy@example.org" with the subject "Your report" should arrive
    When I open the newest email to "visitor@example.org" with the subject "Your report"
    Then the email should have 2 attachments
    And the email should have the attachment "notes.txt"
    And the email should have the attachment "report.pdf"
    And the email should not have the attachment "invoice.pdf"
    And the attachment "report.pdf" should be of the type "application/pdf"
    And the attachment "notes.txt" should be of the type "text/plain"
    And the attachment "notes.txt" should contain "Visits: 42"
    And the attachment "notes.txt" should not contain "Visits: 0"
    And the attachment "report.pdf" should be the same as the file "report.pdf"
    And the attachment "notes.txt" should be the same as the file "notes.txt"
    And the email should be copied to "copy@example.org"
    And the email should not be copied to "visitor@example.org"
    And the email should reply to "reports@example.org"
    And the email should reply to "Webship Reports"

  Scenario: A report without files carries none
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send the report"
    And I open the newest email to "visitor@example.org"
    Then the email should have no attachments
    And the email body should contain "Attached: no files."
